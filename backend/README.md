# NeuroScan inference API

This is a FastAPI server that runs the trained brain tumor models for the React frontend.

## Run it

```bash
cd E:\FYP\backend
.\run.bat
```

`run.bat` always uses this folder's virtual environment (`.venv`). It also creates the environment and installs the requirements if they're missing.

Running plain `uvicorn ...` without activating `.venv` uses your global Python instead, which fails with `No module named 'cv2'`.

- Health check: <http://localhost:8000/health>
- Interactive API docs: <http://localhost:8000/docs>

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Server status and the models it found |
| GET | `/models` | The models the frontend can switch between |
| POST | `/predict` | Multipart form with `file` (PNG/JPG/DICOM) and an optional `model_id`. Returns the class, probabilities, confidence, risk tier, estimated size and position, a Grad-CAM overlay and the preprocessed image (both as base64 PNG) |

## Models

The server automatically finds every `*.keras` file in `E:\FYP\trained modals`. To change this location, set `MODELS_DIR` in `.env`.

A model's `id` is its file name without the extension. Display names, descriptions and the default model are set in `models.json`.

Each model is loaded the first time it's used and then kept in memory.

## How a prediction works

Preprocessing is identical to the training notebook:

1. Convert the image to grayscale.
2. Crop to the brain using the largest contour.
3. Apply CLAHE contrast enhancement.
4. Pad the image to a square and resize it to 224×224.
5. Convert it to 3-channel RGB.

The prediction is the average of the model's output on the original image and its horizontal flip (test-time augmentation).

The server derives these extra values from the Grad-CAM heatmap and the image. They are **estimates** for the UI, not measurements:

- **Heatmap:** for an ensemble, the members' Grad-CAM maps are combined with a weighted geometric mean, so an area stays hot only where every model looked. Weak activations and the background are transparent.
- **Outline and size:** the hotspot (at least 50% of the peak, inside the skull) is refined with the image: Otsu's threshold separates the brighter lesion from the tissue around it. Its largest diameter is converted to mm, assuming the shorter side of the head is about 140 mm (`BRAIN_WIDTH_MM`). The outline is drawn in white on the heatmap.
- **Size is only reported when it is trustworthy:** the hotspot must be compact (at most `MAX_HOTSPOT_FRACTION` = 10% of the head), the outline must be at least `MIN_LESION_CONTRAST` = 20 grey levels brighter than its surroundings and compact (`MIN_SOLIDITY` = 0.6), and the size must be plausible (40 mm for pituitary, 80 mm otherwise). If not, `size_mm` is 0 and `size_note` explains why. Diffuse or non-enhancing tumors, often gliomas, usually get no size.
- **Position:** the centre of the outline, or the heatmap peak when no outline is reliable. It's null for "No tumor".
- **Risk:** a rule-based tier from the tumor type and estimated size.

## Optional authentication

If you set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env`, `/predict` accepts requests only from signed-in Supabase users. The frontend sends the user's session token automatically.
