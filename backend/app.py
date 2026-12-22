"""NeuroScan inference API.

Serves the trained brain-tumor models from `../trained modals` (or MODELS_DIR).

    GET  /health            -> status + loaded models
    GET  /models            -> models the frontend can switch between (single models and ensembles)
    POST /predict           -> multipart: file=<MRI image>, model_id=<id>
                               returns class, calibrated probabilities, risk, size, position,
                               uncertainty warnings, Grad-CAM overlay and the preprocessed image (base64 PNG)

Model metadata, from lowest to highest priority:
    <model>.json next to <model>.keras  measured values written by the notebooks (class names, temperature, accuracy)
    models.json                          display names, description, default, hidden
    ensemble.json in MODELS_DIR          ensemble written by brain_tumor_compare_ensemble.ipynb
Measured values (class names, temperature, test accuracy, ...) always come from the sidecar .json when it exists.

Run:  uvicorn app:app --reload --port 8000
"""

import base64
import io
import json
import os
import threading
import time
from pathlib import Path

import cv2
import httpx
import numpy as np
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import tensorflow as tf  # noqa: E402  (after env var so TF logs stay quiet)

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = Path(os.getenv("MODELS_DIR", BASE_DIR.parent / "trained modals"))
REGISTRY_FILE = Path(os.getenv("MODELS_REGISTRY", BASE_DIR / "models.json"))
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")
# Approximate width of the head in mm (the shorter side of the head outline), used to turn pixels into mm.
BRAIN_WIDTH_MM = float(os.getenv("BRAIN_WIDTH_MM", "140"))
# Estimates above these sizes are treated as failed outlines and not reported (pituitary tumors over 40 mm
# are rare "giant adenomas"; 80 mm is larger than almost any glioma or meningioma on one slice).
MAX_PLAUSIBLE_MM = {"pituitary": float(os.getenv("MAX_PITUITARY_MM", "40"))}
MAX_SIZE_MM = float(os.getenv("MAX_SIZE_MM", "80"))
# Size is only reported when the heatmap hotspot covers at most this fraction of the head, and the outlined
# region is at least this much brighter (0-255) than the tissue around it. Otherwise it is "not estimated".
MAX_HOTSPOT_FRACTION = float(os.getenv("MAX_HOTSPOT_FRACTION", "0.10"))
MIN_LESION_CONTRAST = float(os.getenv("MIN_LESION_CONTRAST", "20"))
MIN_SOLIDITY = float(os.getenv("MIN_SOLIDITY", "0.6"))  # area / convex-hull area of the outline
# Predictions with a calibrated confidence below this (%) are flagged as uncertain.
UNCERTAIN_BELOW = float(os.getenv("UNCERTAIN_BELOW", "70"))
MAX_UPLOAD_BYTES = 25 * 1024 * 1024

# Training used sorted folder names: glioma, meningioma, notumor, pituitary
DEFAULT_CLASSES = ["glioma", "meningioma", "notumor", "pituitary"]
DISPLAY_NAMES = {"glioma": "Glioma", "meningioma": "Meningioma", "notumor": "No tumor", "pituitary": "Pituitary"}
# Values measured by the notebooks: the sidecar .json wins over models.json for these.
MEASURED_KEYS = ("class_names", "use_clahe", "temperature", "test_accuracy", "split_id")

app = FastAPI(title="NeuroScan inference API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------- model registry
def read_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    except (OSError, json.JSONDecodeError) as e:
        print(f"WARNING: ignoring {path}: {e}")
        return {}


def merge(sidecar: dict, override: dict) -> dict:
    cfg = {**sidecar, **override}
    cfg.update({k: sidecar[k] for k in MEASURED_KEYS if k in sidecar})
    return cfg


def load_registry() -> list[dict]:
    """Ensembles first, then every .keras file in MODELS_DIR."""
    overrides = read_json(REGISTRY_FILE)
    singles = []
    for path in sorted(MODELS_DIR.glob("*.keras")):
        cfg = merge(read_json(path.with_suffix(".json")), overrides.get(path.name, {}))
        singles.append({
            "id": path.stem,
            "kind": "single",
            "file": path.name,
            "name": cfg.get("name", path.stem.replace("_", " ")),
            "description": cfg.get("description", ""),
            "architecture": cfg.get("architecture", ""),
            "class_names": cfg.get("class_names", DEFAULT_CLASSES),
            "use_clahe": cfg.get("use_clahe", True),
            "temperature": float(cfg.get("temperature", 1.0)),
            "test_accuracy": cfg.get("test_accuracy"),
            "default": bool(cfg.get("default", False)),
            "hidden": bool(cfg.get("hidden", False)),
        })

    # Ensembles: ensemble.json written by the comparison notebook, or entries in models.json with "members"
    files = {m["file"] for m in singles}
    sources = {"ensemble": merge(read_json(MODELS_DIR / "ensemble.json"), overrides.get("ensemble", {}))}
    sources.update({k: v for k, v in overrides.items() if isinstance(v, dict) and "members" in v and k != "ensemble"})
    ensembles = []
    for eid, cfg in sources.items():
        members = {f: float(w) for f, w in cfg.get("members", {}).items() if float(w) > 0}
        if not members:
            continue
        missing = sorted(set(members) - files)
        if missing:
            print(f"WARNING: ensemble '{eid}' skipped, model files missing from {MODELS_DIR}: {missing}")
            continue
        total = sum(members.values())
        ensembles.append({
            "id": eid,
            "kind": "ensemble",
            "name": cfg.get("name", "Ensemble"),
            "description": cfg.get("description", ""),
            "architecture": cfg.get("architecture", f"Ensemble of {len(members)}"),
            "class_names": cfg.get("class_names", DEFAULT_CLASSES),
            "use_clahe": cfg.get("use_clahe", True),
            "members": {f: w / total for f, w in members.items()},
            "member_temperatures": cfg.get("member_temperatures", {}),
            "temperature": float(cfg.get("temperature", 1.0)),
            "test_accuracy": cfg.get("test_accuracy"),
            "default": bool(cfg.get("default", False)),
            "hidden": bool(cfg.get("hidden", False)),
        })

    models = ensembles + singles
    visible = [m for m in models if not m["hidden"]]
    default = next((m for m in visible if m["default"]), visible[0] if visible else None)
    for m in models:
        m["default"] = m is default
    return models


_cache: dict[str, dict] = {}
_lock = threading.Lock()


def compile_model(model: tf.keras.Model, grad: tf.keras.Model, size: int):
    """Graph-compiled prediction and Grad-CAM functions with fixed input shapes.

    Calling Keras models eagerly re-traces some layers on every request (ConvNeXt's grouped
    convolutions are re-compiled each call on CPU). Compiling once makes a request 5-10x faster.
    """
    @tf.function(input_signature=[tf.TensorSpec([2, size, size, 3], tf.float32)])
    def predict_fn(x):
        return model(x, training=False)

    @tf.function(input_signature=[tf.TensorSpec([1, size, size, 3], tf.float32), tf.TensorSpec([], tf.int32)])
    def cam_fn(img, class_idx):
        with tf.GradientTape() as tape:
            conv, preds = grad(img, training=False)
            score = tf.gather(preds, class_idx, axis=1)
        return conv, tape.gradient(score, conv)

    # trace both once now, so the first real request is not slow
    dummy = tf.zeros([2, size, size, 3], tf.float32)
    predict_fn(dummy)
    cam_fn(dummy[:1], tf.constant(0))
    return predict_fn, cam_fn


def load_single(cfg: dict) -> dict:
    """Load a .keras model once and cache it with its compiled predict / Grad-CAM functions. Call with _lock held."""
    if cfg["id"] not in _cache:
        model = tf.keras.models.load_model(MODELS_DIR / cfg["file"], compile=False)
        conv_layer = find_last_conv_layer(model)
        grad = tf.keras.Model(model.input, [model.get_layer(conv_layer).output, model.output])
        size = int(model.input_shape[1])
        predict_fn, cam_fn = compile_model(model, grad, size)
        _cache[cfg["id"]] = {"cfg": {**cfg, "img_size": size, "gradcam_layer": conv_layer},
                             "model": model, "grad": grad, "predict": predict_fn, "cam": cam_fn}
    return _cache[cfg["id"]]


def get_model(model_id: str) -> tuple[dict, list[dict]]:
    """Return (config, members). A single model is an ensemble of one.

    Each member is {"cfg", "model", "grad", "weight", "temperature"}.
    """
    with _lock:
        registry = {m["id"]: m for m in load_registry()}
        cfg = registry.get(model_id)
        if cfg is None:
            raise HTTPException(404, f"Unknown model '{model_id}'")
        if cfg["kind"] == "single":
            entry = load_single(cfg)
            return {**cfg, "temperature": 1.0}, [{**entry, "weight": 1.0, "temperature": cfg["temperature"]}]
        members = []
        for file, weight in cfg["members"].items():
            entry = load_single(registry[Path(file).stem])
            if entry["cfg"]["class_names"] != cfg["class_names"]:
                raise HTTPException(500, f"Ensemble member {file} has a different class order")
            temperature = float(cfg["member_temperatures"].get(file, entry["cfg"]["temperature"]))
            members.append({**entry, "weight": weight, "temperature": temperature})
        return cfg, members


def find_last_conv_layer(model: tf.keras.Model) -> str:
    names = [l.name for l in model.layers]
    if "top_activation" in names:  # Keras EfficientNet / EfficientNetV2
        return "top_activation"
    for layer in reversed(model.layers):
        shape = getattr(layer, "output", None)
        if shape is not None and len(layer.output.shape) == 4:
            return layer.name
    raise RuntimeError("No convolutional layer found for Grad-CAM")


# ---------------------------------------------------------------- preprocessing (same as training notebook)
_clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))


def is_dicom(data: bytes, filename: str) -> bool:
    return filename.lower().endswith((".dcm", ".dicom")) or data[128:132] == b"DICM"


def decode_image(data: bytes, filename: str) -> np.ndarray:
    """Return a uint8 grayscale image from PNG/JPG/BMP/TIFF or DICOM bytes."""
    if is_dicom(data, filename):
        import pydicom

        ds = pydicom.dcmread(io.BytesIO(data))
        arr = ds.pixel_array.astype(np.float32)
        if arr.ndim == 3:  # multi-frame: take the middle slice
            arr = arr[arr.shape[0] // 2]
        # Robust windowing: clip the extreme 0.5% so a few very bright pixels don't darken the whole slice
        lo, hi = np.percentile(arr, [0.5, 99.5])
        arr = np.clip((arr - lo) / max(hi - lo, 1e-6), 0, 1)
        if getattr(ds, "PhotometricInterpretation", "") == "MONOCHROME1":
            arr = 1 - arr
        return (255 * arr).astype(np.uint8)
    gray = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_GRAYSCALE)
    if gray is None:
        raise HTTPException(400, "Could not read the image. Upload a PNG, JPG or DICOM file.")
    return gray


def color_fraction(data: bytes) -> float:
    """Fraction of clearly colored pixels. MRI slices are grayscale, so this is ~0 for a real scan."""
    bgr = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if bgr is None:
        return 0.0
    small = cv2.resize(bgr, (128, 128), interpolation=cv2.INTER_AREA)
    sat = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)[..., 1]
    return float((sat > 60).mean())


def crop_brain(gray: np.ndarray) -> tuple[np.ndarray, bool]:
    """Crop to the largest bright contour (the head). Returns (image, whether a brain outline was found)."""
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    _, th = cv2.threshold(blur, 45, 255, cv2.THRESH_BINARY)
    th = cv2.dilate(cv2.erode(th, None, iterations=2), None, iterations=2)
    cnts, _ = cv2.findContours(th, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return gray, False
    x, y, w, h = cv2.boundingRect(max(cnts, key=cv2.contourArea))
    if w * h < 0.1 * gray.size:
        return gray, False
    return gray[y:y + h, x:x + w], True


def pad_to_square(img: np.ndarray) -> np.ndarray:
    h, w = img.shape[:2]
    s = max(h, w)
    top, left = (s - h) // 2, (s - w) // 2
    return cv2.copyMakeBorder(img, top, s - h - top, left, s - w - left, cv2.BORDER_CONSTANT, value=0)


def preprocess(cropped: np.ndarray, img_size: int, use_clahe: bool) -> np.ndarray:
    gray = _clahe.apply(cropped) if use_clahe else cropped
    gray = cv2.resize(pad_to_square(gray), (img_size, img_size), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB)


def calibrate(p: np.ndarray, temperature: float) -> np.ndarray:
    """Temperature scaling of probabilities (same as the notebooks): softmax(log(p) / T)."""
    if abs(temperature - 1.0) < 1e-6:
        return p
    lp = np.log(np.clip(p, 1e-12, 1.0)) / temperature
    e = np.exp(lp - lp.max())
    return e / e.sum()


# ---------------------------------------------------------------- Grad-CAM + derived measurements
def grad_cam(cam_fn, img: np.ndarray, class_idx: int) -> np.ndarray:
    conv, grads = cam_fn(tf.constant(img[None], tf.float32), tf.constant(class_idx, tf.int32))
    weights = tf.reduce_mean(grads, axis=(0, 1, 2))
    cam = tf.nn.relu(tf.reduce_sum(conv[0] * weights, axis=-1)).numpy()
    cam = cam / (cam.max() + 1e-8)
    return cv2.resize(cam, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def head_mask(gray: np.ndarray) -> np.ndarray:
    """Filled mask of the head in the preprocessed image (holes such as dark ventricles or necrosis are filled)."""
    _, th = cv2.threshold(gray, 15, 255, cv2.THRESH_BINARY)
    th = cv2.morphologyEx(th, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    cnts, _ = cv2.findContours(th, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    mask = np.zeros_like(gray)
    if cnts:
        cv2.drawContours(mask, [max(cnts, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    return mask > 0


def fill_holes(mask: np.ndarray) -> np.ndarray:
    cnts, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = np.zeros(mask.shape, np.uint8)
    cv2.drawContours(out, cnts, -1, 1, cv2.FILLED)
    return out > 0


def max_diameter(mask: np.ndarray) -> float:
    """Largest distance between two points of the region (max Feret diameter, as in a clinical 'largest diameter')."""
    cnts, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cnts:
        return 0.0
    hull = cv2.convexHull(np.vstack(cnts)).reshape(-1, 2).astype(np.float32)
    if len(hull) < 2:
        return 1.0
    return float(np.sqrt(((hull[:, None] - hull[None]) ** 2).sum(-1)).max()) + 1.0


def estimate_lesion(cam: np.ndarray, gray: np.ndarray, head: np.ndarray) -> tuple[np.ndarray | None, bool]:
    """Rough lesion outline: Grad-CAM says *where* to look, image intensity gives the *outline*.

    Grad-CAM maps are coarse (7x7 to 12x12 cells upscaled), so measuring the heatmap blob directly gives a
    size that depends on the model rather than the scan. Instead:
      1. take the Grad-CAM hotspot inside the head (>= 50% of the peak), the component containing the peak;
      2. in a slightly larger window around it, split pixels into bright / dark with Otsu's threshold
         (most tumors in this dataset are contrast-enhancing, so brighter than the surrounding tissue);
      3. keep the bright component that overlaps the hotspot most and fill its holes (necrotic cores);
      4. if that result is implausible (much smaller or larger than the hotspot), fall back to the hotspot.
    This is an estimate for orientation only, not a segmentation.

    Returns (outline, reliable). `reliable` is False when the heatmap is too diffuse or the region does not stand
    out from the surrounding tissue; the caller then reports no size instead of a misleading number.
    """
    focus = cam * head
    if focus.max() <= 0:
        return None, False
    py, px = np.unravel_index(np.argmax(focus), focus.shape)
    _, labels = cv2.connectedComponents((focus >= 0.5 * focus.max()).astype(np.uint8))
    hotspot = labels == labels[py, px]
    diffuse = hotspot.sum() > MAX_HOTSPOT_FRACTION * max(head.sum(), 1)

    r = max(3, int(0.04 * gray.shape[1]))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    # search inside the skull only: peel off a rim of ~4% (skull and scalp fat are bright and would be picked up)
    inner = cv2.erode(head.astype(np.uint8), kernel) > 0
    window = (cv2.dilate(hotspot.astype(np.uint8), kernel) > 0) & inner
    values = gray[window]
    if values.size < 20 or values.max() - values.min() < 10:
        return hotspot, False
    t, _ = cv2.threshold(values.reshape(-1, 1).astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    bright = ((gray > t) & window).astype(np.uint8)
    bright = cv2.morphologyEx(bright, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, comp = cv2.connectedComponents(bright)
    if n <= 1:
        return hotspot, False
    overlap = np.bincount(comp[hotspot], minlength=n)
    overlap[0] = 0
    lesion = fill_holes(comp == int(np.argmax(overlap)))
    ratio = lesion.sum() / max(hotspot.sum(), 1)
    if overlap.max() == 0 or not 0.05 <= ratio <= 1.5:
        return hotspot, False

    # Does the outlined region actually stand out from a ring of tissue around it?
    ring = (cv2.dilate(lesion.astype(np.uint8), kernel) > 0) & ~lesion & head
    contrast = float(gray[lesion].mean() - gray[ring].mean()) if ring.any() else 0.0
    # Is it compact? Branching outlines (vessels, folds) have a low area / convex-hull-area ratio.
    hull = cv2.convexHull(np.argwhere(lesion)[:, ::-1].astype(np.int32))
    solidity = lesion.sum() / max(cv2.contourArea(hull), 1.0)
    return lesion, (not diffuse) and contrast >= MIN_LESION_CONTRAST and solidity >= MIN_SOLIDITY


def consensus_cam(cams: list[np.ndarray], weights: list[float]) -> np.ndarray:
    """Weighted geometric mean of the members' heatmaps: a region stays hot only if every model looked there.
    (An arithmetic mean is dominated by the coarse, diffuse maps.)"""
    if len(cams) == 1:
        return cams[0]
    log = sum(w * np.log(c + 0.05) for c, w in zip(cams, weights)) / sum(weights)
    cam = np.exp(log) - 0.05
    cam -= cam.min()
    return (cam / (cam.max() + 1e-8)).clip(0, 1)


def overlay(img: np.ndarray, cam: np.ndarray, head: np.ndarray, lesion: np.ndarray | None) -> np.ndarray:
    """Heatmap only where the model looked (transparent for weak activations and outside the head),
    with the estimated lesion outline in white."""
    heat = cv2.cvtColor(cv2.applyColorMap(np.uint8(255 * cam), cv2.COLORMAP_JET), cv2.COLOR_BGR2RGB)
    alpha = (0.6 * np.clip((cam - 0.2) / 0.8, 0, 1) * head)[..., None]
    out = np.uint8((1 - alpha) * img + alpha * heat)
    if lesion is not None and lesion.any():
        cnts, _ = cv2.findContours(lesion.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(out, cnts, -1, (255, 255, 255), max(1, img.shape[1] // 200), cv2.LINE_AA)
    return out


def region_name(tumor: str, x: float | None, y: float | None) -> str:
    if tumor == "notumor" or x is None or y is None:
        return "—"
    if tumor == "pituitary":
        return "Sellar / pituitary region"
    vert = "Upper" if y < 38 else "Lower" if y > 62 else "Central"
    horiz = "left" if x < 38 else "right" if x > 62 else "midline"
    return f"{vert} {horiz} (image coordinates)"


def risk_level(tumor: str, size_mm: float, confidence: float) -> str:
    """Rule-based triage tier for the UI. Not a clinical risk score."""
    if tumor == "notumor":
        return "Low" if confidence >= 70 else "Moderate"
    if tumor == "glioma":
        return "Critical" if size_mm >= 30 else "High"
    if tumor == "meningioma":
        return "High" if size_mm >= 30 else "Moderate"
    return "High" if size_mm >= 20 else "Moderate"  # pituitary


def to_png_b64(rgb: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()


# ---------------------------------------------------------------- inference
def run_inference(data: bytes, filename: str, model_id: str | None) -> dict:
    registry = load_registry()
    if not registry:
        raise HTTPException(503, f"No .keras models found in {MODELS_DIR}")
    model_id = model_id or next(m["id"] for m in registry if m["default"])
    cfg, members = get_model(model_id)

    t0 = time.perf_counter()
    if not is_dicom(data, filename) and color_fraction(data) > 0.15:
        raise HTTPException(422, "This looks like a color photo, not an MRI scan. Upload a grayscale brain MRI slice.")
    cropped, found_brain = crop_brain(decode_image(data, filename))
    classes = cfg["class_names"]
    warnings: list[str] = []
    if not found_brain:
        warnings.append("No clear brain outline was found in the image, so the result may be unreliable.")

    # Every member: preprocess at its own size, TTA (original + horizontal flip), then calibrate.
    images, member_probs = {}, []
    for m in members:
        size = m["cfg"]["img_size"]
        if size not in images:
            images[size] = preprocess(cropped, size, cfg["use_clahe"]).astype("float32")
        img = images[size]
        p = m["predict"](tf.constant(np.stack([img, img[:, ::-1]]), tf.float32)).numpy().mean(0)
        member_probs.append(calibrate(p, m["temperature"]))
    probs = calibrate(sum(m["weight"] * p for m, p in zip(members, member_probs)), cfg["temperature"])

    idx = int(np.argmax(probs))
    tumor = classes[idx]
    confidence = float(probs[idx] * 100)
    runner_up = int(np.argsort(probs)[-2])
    uncertain = confidence < UNCERTAIN_BELOW
    if uncertain:
        warnings.append(f"Low confidence ({confidence:.0f}%). Second most likely: "
                        f"{DISPLAY_NAMES.get(classes[runner_up], classes[runner_up])} ({probs[runner_up] * 100:.0f}%).")
    votes = {classes[int(np.argmax(p))] for p in member_probs}
    if len(votes) > 1:
        uncertain = True
        warnings.append("The ensemble's models disagree: " + ", ".join(
            f"{m['cfg']['name']} → {DISPLAY_NAMES.get(c, c)}"
            for m, p in zip(members, member_probs) for c in [classes[int(np.argmax(p))]]))

    # Grad-CAM: consensus of the members' heatmaps, shown on the largest member's input
    display_size = max(images)
    display = images[display_size]
    cams = [cv2.resize(grad_cam(m["cam"], images[m["cfg"]["img_size"]], idx), (display_size, display_size),
                       interpolation=cv2.INTER_CUBIC).clip(0, 1) for m in members]
    cam = consensus_cam(cams, [m["weight"] for m in members])

    # Position and size: estimated lesion outline (see estimate_lesion). No size when it is not reliable.
    gray = display[..., 0].astype(np.uint8)
    head = head_mask(gray)
    size_mm, x, y, size_note, outline = 0.0, None, None, None, None
    if tumor != "notumor":
        lesion, reliable = estimate_lesion(cam, gray, head)
        estimate = 0.0
        if lesion is not None and lesion.any() and reliable:
            ys, xs = np.nonzero(head)
            head_px = min(xs.max() - xs.min(), ys.max() - ys.min()) + 1 if xs.size else display_size
            estimate = max_diameter(lesion) * BRAIN_WIDTH_MM / head_px
            reliable = estimate <= MAX_PLAUSIBLE_MM.get(tumor, MAX_SIZE_MM)
        if reliable:
            size_mm = round(estimate, 1)
            ly, lx = np.nonzero(lesion)
            x, y = 100 * lx.mean() / display_size, 100 * ly.mean() / display_size
            outline = lesion
        else:
            # position = where the model looked most; size is not reported
            py, px = np.unravel_index(np.argmax(cam * head), cam.shape)
            x, y = 100 * px / display_size, 100 * py / display_size
            size_note = ("Size not estimated: the heatmap is too spread out, or no clear, plausible tumor outline "
                         "could be found around it. Measure on the scan if needed.")

    return {
        "model_id": cfg["id"],
        "model_name": cfg["name"],
        "tumor_type": DISPLAY_NAMES.get(tumor, tumor),
        "class_key": tumor,
        "confidence": round(confidence, 2),
        "probabilities": {DISPLAY_NAMES.get(c, c): round(float(p) * 100, 2) for c, p in zip(classes, probs)},
        "risk": risk_level(tumor, size_mm, confidence),
        "size_mm": size_mm,
        "position": {"region": region_name(tumor, x, y),
                     "x": None if x is None else round(x, 1), "y": None if y is None else round(y, 1)},
        "uncertain": uncertain,
        "warnings": warnings,
        "size_note": size_note,
        "heatmap_png": to_png_b64(overlay(display.astype(np.uint8), cam, head, outline)),
        "processed_png": to_png_b64(display.astype(np.uint8)),
        "inference_ms": round((time.perf_counter() - t0) * 1000),
    }


# ---------------------------------------------------------------- auth (optional)
async def verify_user(authorization: str | None = Header(default=None)) -> None:
    """If SUPABASE_URL is configured, only signed-in Supabase users may call /predict."""
    if not SUPABASE_URL:
        return
    if not authorization:
        raise HTTPException(401, "Sign in required")
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(f"{SUPABASE_URL}/auth/v1/user",
                             headers={"Authorization": authorization, "apikey": SUPABASE_ANON_KEY})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid or expired session")


# ---------------------------------------------------------------- routes
def public_info(m: dict) -> dict:
    return {k: m.get(k) for k in ("id", "kind", "name", "description", "architecture", "test_accuracy", "default")}


def warm_up_default() -> None:
    """Load and compile the default model (all ensemble members) in the background at startup."""
    try:
        default = next((m for m in load_registry() if m["default"]), None)
        if default:
            t = time.perf_counter()
            get_model(default["id"])
            print(f"Warmed up '{default['id']}' in {time.perf_counter() - t:.0f}s")
    except Exception as e:  # never stop the server because of the warm-up
        print(f"WARNING: warm-up failed: {e}")


@app.on_event("startup")
def start_warm_up() -> None:
    if os.getenv("WARM_UP", "1") != "0":
        threading.Thread(target=warm_up_default, daemon=True).start()


@app.get("/health")
def health():
    return {"status": "ok", "models_dir": str(MODELS_DIR), "models": [m["id"] for m in load_registry()],
            "loaded": list(_cache), "auth": bool(SUPABASE_URL)}


@app.get("/models")
def list_models():
    return [public_info(m) for m in load_registry() if not m["hidden"]]


@app.post("/predict", dependencies=[Depends(verify_user)])
async def predict(file: UploadFile = File(...), model_id: str | None = Form(default=None)):
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File is larger than 25 MB")
    # TensorFlow work is blocking: run it in a worker thread so the server keeps answering other requests
    return await run_in_threadpool(run_inference, data, file.filename or "", model_id)
