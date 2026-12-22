/**
 * Facts shown on the "About the AI" page. Numbers come from brain_tumor_compare_ensemble.ipynb
 * (shared split 008ce83f5716, 867 test images) and the model .json files in "trained modals/".
 * Update this file when the models are retrained.
 */

export const SPLIT_ID = "008ce83f5716";

export interface ModelResult {
  name: string;
  family: string;
  input: number | string;
  params: string;
  temperature: number;
  gradcamLayer: string;
  valAcc: number;
  testAcc: number;
  ci: [number, number];
  macroF1: number;
  auc: number;
  tumorSensitivity: number;
  ece: number;
  errors: number;
  note: string;
  recommended?: boolean;
}

export const MODELS: ModelResult[] = [
  {
    name: "Ensemble (3 models)", family: "Equal-weight average of the three models below", input: "224 / 288 / 384",
    params: "≈ 52 M total", temperature: 0.9232, gradcamLayer: "Consensus of members",
    valAcc: 98.51, testAcc: 98.85, ci: [98.04, 99.54], macroF1: 98.83, auc: 0.9997, tumorSensitivity: 99.86, ece: 0.0066, errors: 10,
    note: "Default. Best AUC, and flags results where its members disagree.", recommended: true,
  },
  {
    name: "ConvNeXt-Tiny", family: "Modern CNN with transformer-style design", input: 288,
    params: "≈ 28 M", temperature: 0.6098, gradcamLayer: "layer_normalization_1",
    valAcc: 98.28, testAcc: 98.96, ci: [98.15, 99.54], macroF1: 98.93, auc: 0.9982, tumorSensitivity: 99.86, ece: 0.0031, errors: 9,
    note: "Best single model on validation; best calibrated.",
  },
  {
    name: "EfficientNetV2-S", family: "Fused-MBConv CNN", input: 384,
    params: "≈ 20 M", temperature: 0.6333, gradcamLayer: "top_activation",
    valAcc: 98.16, testAcc: 98.96, ci: [98.15, 99.54], macroF1: 98.96, auc: 0.9965, tumorSensitivity: 99.72, ece: 0.0067, errors: 9,
    note: "Highest input resolution, so it sees the most detail.",
  },
  {
    name: "EfficientNetB0", family: "Compound-scaled CNN", input: 224,
    params: "4.05 M", temperature: 0.6097, gradcamLayer: "top_activation",
    valAcc: 98.05, testAcc: 98.15, ci: [97.23, 99.08], macroF1: 98.16, auc: 0.9985, tumorSensitivity: 100, ece: 0.0075, errors: 16,
    note: "Smallest and fastest; missed no tumor on the test set.",
  },
];

export const SPLIT = [
  { cls: "Glioma", raw: 1800, clean: 1717, train: 1234, val: 238, test: 245 },
  { cls: "Meningioma", raw: 1800, clean: 1618, train: 1149, val: 238, test: 231 },
  { cls: "No tumor", raw: 1800, clean: 1019, train: 714, val: 153, test: 152 },
  { cls: "Pituitary", raw: 1800, clean: 1747, train: 1266, val: 242, test: 239 },
];

export const CLEANING = [
  "Compute a perceptual hash (pHash) of every image.",
  "Remove 987 exact duplicates.",
  "Group near-duplicates (hashes differing by 5 bits or less): 811 groups, the largest with 10 images.",
  "Remove 112 images whose group carried conflicting labels.",
  "Ignore the dataset's own train/test folders and re-split 70 / 15 / 15 with StratifiedGroupKFold, so no near-duplicate group crosses the split.",
];

export const PREPROCESSING = [
  { step: "Grayscale", detail: "8-bit grayscale. DICOM: middle frame, clipped to the 0.5–99.5 percentile, scaled to 0–255." },
  { step: "Crop to the brain", detail: "Gaussian blur 5×5, threshold 45, erode/dilate ×2, crop to the largest contour (kept whole if it covers under 10%)." },
  { step: "CLAHE", detail: "Contrast-limited adaptive histogram equalization, clip limit 2.0, 8×8 tiles." },
  { step: "Pad to square", detail: "Black borders keep the aspect ratio." },
  { step: "Resize", detail: "Area interpolation to 224, 288 or 384 px depending on the model." },
  { step: "3 channels", detail: "Gray copied to RGB for the ImageNet-pretrained backbones; normalization is inside each model." },
];

export const AUGMENTATION = [
  { name: "Horizontal flip", b0: "Yes", ft: "Yes" },
  { name: "Rotation", b0: "±15°", ft: "±15°" },
  { name: "Zoom", b0: "±10%", ft: "−15% to +10%" },
  { name: "Translation", b0: "—", ft: "±5%" },
  { name: "Contrast", b0: "±15%", ft: "±20%" },
  { name: "Brightness", b0: "±10%", ft: "±10%" },
];

export const TRAINING = [
  { name: "Stage 1 (head only)", b0: "5 epochs, Adam 1e-3", ft: "3 epochs, Adam 1e-3" },
  { name: "Stage 2 (full network)", b0: "Adam 1e-4", ft: "AdamW, peak 1e-4, clip norm 1.0" },
  { name: "LR schedule", b0: "ReduceLROnPlateau ×0.3, patience 3", ft: "2-epoch warm-up, then cosine decay" },
  { name: "Weight decay", b0: "—", ft: "0.05 (ConvNeXt), 1e-4 (V2-S)" },
  { name: "Max epochs", b0: "35", ft: "43" },
  { name: "Early stopping", b0: "Val loss, patience 7", ft: "Val loss, patience 8" },
  { name: "Batch size", b0: "32", ft: "16" },
  { name: "Precision", b0: "float32", ft: "Mixed float16, exported float32" },
  { name: "Loss", b0: "Cross-entropy, label smoothing 0.1, balanced class weights", ft: "Same" },
  { name: "Dropout", b0: "0.4", ft: "0.3" },
];

export const MCNEMAR = [
  { vs: "EfficientNetB0", onlyRef: 8, onlyThis: 1, p: 0.039 },
  { vs: "EfficientNetV2-S", onlyRef: 3, onlyThis: 3, p: 1 },
  { vs: "Ensemble", onlyRef: 1, onlyThis: 0, p: 1 },
];

export const OUTPUTS = [
  { name: "Tumor type", how: "Class with the highest calibrated probability.", trust: "Measured: 98.2–99.0% test accuracy" },
  { name: "Confidence", how: "That class's probability after temperature scaling.", trust: "Calibrated: error under 1%" },
  { name: "Class probabilities", how: "All four calibrated probabilities; they add up to 100%.", trust: "Calibrated" },
  { name: "Heatmap (Grad-CAM)", how: "Where the model looked. For the ensemble, a region stays hot only if every model looked there.", trust: "Attention, not the tumor boundary" },
  { name: "Size (mm)", how: "Largest diameter of an intensity outline found around the heatmap peak, assuming a 140 mm brain width.", trust: "Rough estimate; often not reported" },
  { name: "Position", how: "Centre of that outline, as x/y % of the image and Upper/Central/Lower × left/midline/right.", trust: "Image coordinates, not anatomy" },
  { name: "Risk", how: "Rule on tumor type, size and confidence (table below).", trust: "Not a clinical grade" },
  { name: "Warnings", how: "Confidence under 70%, ensemble members disagree, or no brain outline found.", trust: "Rule-based" },
];

export const RISK_RULES = [
  { type: "Glioma", rule: "High; Critical if 30 mm or larger" },
  { type: "Meningioma", rule: "Moderate; High if 30 mm or larger" },
  { type: "Pituitary", rule: "Moderate; High if 20 mm or larger" },
  { type: "No tumor", rule: "Low; Moderate if confidence is below 70%" },
];

export const LIMITATIONS: { group: string; items: string[] }[] = [
  {
    group: "Data and models",
    items: [
      "One public Kaggle dataset of 2D JPG slices; no testing on other hospitals, scanners or protocols. Real clinical accuracy will be lower.",
      "Split by image group, not by patient (no patient IDs), so slices of one patient may appear in both train and test.",
      "Small test classes: one error on the 152 “no tumor” images moves its score by about 0.7%. The top models' confidence intervals overlap.",
      "Only four classes: other conditions (metastasis, stroke, MS, post-surgery changes) are forced into one of them.",
      "Color photos are rejected, but other grayscale images (CT, X-ray) still get a prediction.",
      "One 2D slice of one sequence; clinical MRI is 3D and multi-sequence. For DICOM only the middle frame is used.",
    ],
  },
  {
    group: "Outputs",
    items: [
      "Size is an estimate from a heatmap-guided outline, not a segmentation, and is left out when it is unreliable.",
      "Position is in image coordinates; the slice orientation is unknown.",
      "The heatmap shows attention, not the tumor boundary.",
      "The risk tier is a simple rule, not a WHO or clinical grade.",
    ],
  },
  {
    group: "System",
    items: [
      "Not a medical device: no regulatory approval or clinical validation.",
      "No separation between organizations; DICOM files are stored without anonymization; no audit log.",
      "CPU-only, single-process AI server: a few seconds per scan, longer for the ensemble.",
    ],
  },
];
