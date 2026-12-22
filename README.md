# Brain Tumor MRI Classification (FYP)

This project classifies brain MRI images into glioma, meningioma, pituitary tumor or no tumor. It uses transfer learning with EfficientNet and trains on Google Colab, reading the dataset from Google Drive.

| File | Purpose |
|---|---|
| `brain_tumor_training.ipynb` | Full training notebook for Google Colab |

## 1. Get the dataset

Download the **Brain Tumor MRI Dataset** by Masoud Nickparvar from Kaggle:
<https://www.kaggle.com/datasets/masoudnickparvar/brain-tumor-mri-dataset>

After you extract it, you should have this layout:

```
Training/
  glioma/  meningioma/  notumor/  pituitary/
Testing/
  glioma/  meningioma/  notumor/  pituitary/
```

Any layout where **each image's parent folder is its class name** also works. For example, `glioma/*.jpg` and `notumor/*.jpg` with no Training/Testing folders is fine.

## 2. Upload the dataset to Google Drive

1. Zip the dataset so that `Training/` and `Testing/` are inside the zip. Name it `brain_tumor_dataset.zip`.
2. In Google Drive, create a folder called `FYP` in **My Drive**.
3. Upload the zip into that folder. The result should be:

```
My Drive/
  FYP/
    brain_tumor_dataset.zip
    outputs/          <- the notebook creates this and saves results here
```

A single zip is strongly recommended. Colab copies it and extracts it in seconds, while reading around 7,000 separate files from Drive is very slow. If you upload an unzipped folder instead, name it `MyDrive/FYP/brain_tumor_dataset` and the notebook will use it.

## 3. Train on Colab

1. Go to <https://colab.research.google.com>, then **File → Upload notebook**, and choose `brain_tumor_training.ipynb`. Alternatively, put the notebook in Drive and open it with Colab.
2. Select **Runtime → Change runtime type → T4 GPU**.
3. If your Drive paths differ from the ones above, edit the **CONFIG** cell.
4. Select **Runtime → Run all**, and allow Drive access when asked.

Training takes about 15 to 30 minutes on a T4 with EfficientNetB0.

## What the notebook does

1. **Mounts Drive** and copies the dataset to the local Colab disk.
2. **Removes duplicates.** It computes a perceptual hash of each image, drops exact duplicates, and drops images whose duplicates have conflicting labels.
3. **Makes a leak-free split** with `StratifiedGroupKFold`: 70% train, 15% validation and 15% test. Near-duplicate images never appear on both sides of the split. The dataset's original Training/Testing split is replaced because it contains duplicates across the two sides.
4. **Preprocesses each image.** It crops the brain region using the largest contour, applies CLAHE contrast enhancement, pads to a square, and resizes to 224×224.
5. **Augments the training data** with horizontal flips, ±15° rotation, zoom, and brightness and contrast shifts.
6. **Uses an EfficientNetB0 model pretrained on ImageNet**, with a new head: global average pooling, dropout of 0.4, and a softmax layer.
7. **Trains in two stages:**
   - Stage 1 freezes the backbone and trains only the head, at a learning rate of 1e-3.
   - Stage 2 fine-tunes the whole network at a learning rate of 1e-4, with BatchNorm layers kept frozen.

   Training uses label smoothing (0.1), class weights, early stopping and ReduceLROnPlateau.
8. **Evaluates on the test set:**
   - accuracy with and without test-time augmentation
   - per-class precision, recall and F1
   - confusion matrix
   - ROC curves and macro ROC-AUC
9. **Creates Grad-CAM heatmaps** that show which parts of the image the model used.
10. **Saves everything to `MyDrive/FYP/outputs/`.**
11. **Predicts on images you upload.**

## Outputs (in `MyDrive/FYP/outputs/`)

| File | Content |
|---|---|
| `best_model.keras` | Best checkpoint by validation loss, saved during training |
| `brain_tumor_EfficientNetB0.keras` | Final model |
| `model_info.json` | Class names, image size, preprocessing settings and test scores |
| `test_report.txt` | Accuracy, ROC-AUC and per-class metrics |
| `confusion_matrix.png`, `roc_curves.png`, `training_curves.png` | Plots for the report |
| `gradcam_examples.png`, `preprocessing_examples.png` | Figures for the report |
| `training_log.csv`, `split_counts.csv` | Per-epoch log and dataset split sizes |

## Tips

- **For higher accuracy,** set `BACKBONE = "EfficientNetB3"` in CONFIG. It uses 300 px images and is slower.
- **Expected result:** about 95–99% test accuracy. The score may be slightly lower than notebooks that skip duplicate removal, but it is honest. If you see 100%, suspect data leakage.
- **If Colab disconnects,** `best_model.keras` is already saved on Drive. You can load it with `tf.keras.models.load_model(...)` and then run the evaluation cells.
- **To use the model later,** apply the same preprocessing that is used in training. The `preprocess_image()` function in the notebook does this: crop, CLAHE, pad, then resize. Give the model raw pixel values from 0 to 255, because EfficientNet normalizes its input internally.

---

# Getting more accuracy: extra fine-tuned models and an ensemble

| Notebook | Purpose |
|---|---|
| `brain_tumor_training_finetune.ipynb` | Trains one stronger model per run: EfficientNetV2-S (384 px), ConvNeXt-Tiny, EfficientNetB3, DenseNet121 or ResNet50V2. Uses AdamW, a warm-up and cosine learning-rate schedule, mixed precision, temperature calibration, a 95% CI and error analysis. It **requires** the shared `split.csv`. |
| `brain_tumor_compare_ensemble.ipynb` | Checks that every model was trained on the same split, compares them on the same test images (bootstrap CIs and McNemar's test), and builds a weighted ensemble chosen on the validation set. Writes `ensemble.json` for the backend. |

Recommended order:

1. Re-run `brain_tumor_training.ipynb` (model 1), so that it is trained on the saved `MyDrive/FYP/split.csv`. Its original run used a different split from model 2.
2. Run `brain_tumor_training_finetune.ipynb` with `BACKBONE = "EfficientNetV2S"`, then again with `"ConvNeXtTiny"`.
   If the kernel crashes or Colab disconnects after training has started saving checkpoints, set `SKIP_TRAINING = True` in CONFIG and **Run All**. The notebook loads `best_<BACKBONE>_ft.keras` from Drive and finishes evaluation and saving without retraining.
3. Run `brain_tumor_compare_ensemble.ipynb`.
4. Copy each `brain_tumor_*.keras` file and its matching `.json` file into `trained modals/`, along with `outputs_ensemble/ensemble.json`. Then restart the backend. The ensemble becomes the default model.

---

# Full application

| Folder | What it is |
|---|---|
| `brain_tumor_training.ipynb` | Colab training notebook (above) |
| `trained modals/` | Trained `.keras` models downloaded from Drive |
| `backend/` | FastAPI server that runs the models: prediction, Grad-CAM, model switching. See `backend/README.md` |
| `MRIFrontend/` | React web app (Lovable design) with Doctor, MRI Technician and Patient roles, using Supabase. See `MRIFrontend/README.md` |

To run everything locally:

1. `cd backend` → `.\run.bat`
2. `cd MRIFrontend` → `npm run dev` → open http://localhost:5173

Before step 2 works, connect Supabase by following `MRIFrontend/README.md`.
