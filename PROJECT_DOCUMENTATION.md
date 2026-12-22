# NeuroScan: AI-Assisted Brain Tumor Classification from MRI

**Final Year Project: technical documentation**

NeuroScan is a web application that classifies brain MRI images into four categories: **glioma, meningioma, pituitary tumor, or no tumor**. It does this with deep-learning models trained by transfer learning. It also shows a Grad-CAM heatmap of the image regions behind each prediction.

The application supports a clinical-style workflow with three user roles:

- **MRI Technician:** uploads and analyzes scans.
- **Doctor:** reviews the AI result and writes the diagnosis.
- **Patient:** views their own finalized reports.

> **Scope:** NeuroScan is a research and educational prototype. It is not a medical device, has not been clinically validated, and must not be used to make diagnostic decisions. See [Section 10: Limitations](#10-limitations).

---

## Contents

1. [Summary of results](#1-summary-of-results)
2. [System architecture](#2-system-architecture)
3. [Dataset and data pipeline](#3-dataset-and-data-pipeline)
4. [Machine learning models](#4-machine-learning-models)
5. [Inference backend (FastAPI)](#5-inference-backend-fastapi)
6. [Web frontend (React)](#6-web-frontend-react)
7. [Database, storage and security (Supabase)](#7-database-storage-and-security-supabase)
8. [End-to-end workflow](#8-end-to-end-workflow)
9. [Verification performed](#9-verification-performed)
10. [Limitations](#10-limitations)
11. [Future work](#11-future-work)
12. [How to run](#12-how-to-run)
13. [Repository structure](#13-repository-structure)

---

## 1. Summary of results

| | Model 1 | Model 2 |
|---|---|---|
| Architecture | EfficientNetB0 (ImageNet pretrained) | DenseNet121 (ImageNet pretrained) |
| Input | 224 × 224 RGB, preprocessed MRI | 224 × 224 RGB, preprocessed MRI |
| Parameters | ≈ 4.0 M | 7.04 M |
| Held-out test images | 867 | 882 |
| **Test accuracy** (with test-time augmentation) | **97.58 %** | **97.39 %** |
| Test accuracy (without TTA) | 97.35 % | 97.51 % |
| Macro ROC-AUC | 0.9988 | 0.9955 |
| Macro F1 | 0.9749 | 0.9748 |

Each model was evaluated on its own held-out test set, after duplicate removal. As explained in [Section 10.1](#101-data-and-model), the two test sets are **not identical**, so these numbers are not a head-to-head comparison.

---

## 2. System architecture

```
┌──────────────────────────┐   HTTPS (auth, data, files)   ┌──────────────────────────────┐
│  React web app (browser) │ ─────────────────────────────▶│  Supabase                    │
│  MRIFrontend/            │                               │  • Auth (email + password)   │
│  • Role-based UI         │                               │  • PostgreSQL + Row Level    │
│  • Upload / review / view│                               │    Security                  │
└────────────┬─────────────┘                               │  • Private file storage      │
             │ multipart image + model id                  └──────────────────────────────┘
             ▼
┌──────────────────────────┐   loads      ┌───────────────────────────────┐
│  Inference API (Python)  │ ────────────▶│  trained modals/*.keras       │
│  backend/app.py          │              │  (trained in Google Colab)    │
│  FastAPI + TensorFlow    │              └───────────────────────────────┘
│  preprocessing, predict, │
│  Grad-CAM, measurements  │
└──────────────────────────┘
```

| Layer | Technology |
|---|---|
| Model training | Google Colab (Tesla T4 GPU), TensorFlow 2.21 / Keras 3, scikit-learn, OpenCV, imagehash |
| Inference API | Python 3.13, FastAPI, Uvicorn, TensorFlow 2.21, OpenCV, pydicom |
| Frontend | React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS 4, shadcn/ui (Radix UI), lucide-react icons, sonner toasts |
| Backend-as-a-service | Supabase: Auth, PostgreSQL with Row Level Security, Storage |
| UI design | Designed in Lovable; the generated components were reused and made functional |

---

## 3. Dataset and data pipeline

### 3.1 Dataset

The models use the **Brain Tumor MRI Dataset** (Masoud Nickparvar, Kaggle). It combines the Figshare, SARTAJ and Br35H datasets and contains 2D MRI slices as JPG images.

| Class | Images (raw) | After cleaning |
|---|---|---|
| Glioma | 1,800 | 1,717 |
| Meningioma | 1,800 | 1,618 |
| No tumor | 1,800 | 1,019 |
| Pituitary | 1,800 | 1,747 |
| **Total** | **7,200** | **6,101** |

### 3.2 Leakage prevention: duplicate removal

Public MRI datasets contain repeated and near-identical slices, sometimes in both the training and testing folders. A model can memorize these, which inflates test accuracy. The training notebooks therefore:

1. **Compute a perceptual hash** (pHash) of every image.
2. **Remove exact duplicates.** 987 images were removed.
3. **Group near-duplicates.** Images whose hashes differ by 5 bits or fewer are linked into groups using connected components. This produced 811 groups with more than one image; the largest group has 10 images.
4. **Remove label conflicts.** 112 images appeared under different class labels and were removed as label noise.
5. **Discard the dataset's original Training/Testing folders** and re-split the data, so that each near-duplicate group stays on one side of the split.

### 3.3 Train, validation and test split

The data is split 70 / 15 / 15 using `StratifiedGroupKFold`. This keeps the class proportions the same in each set, and keeps every near-duplicate group within one set.

| Split | Model 1 | Model 2 |
|---|---|---|
| Train | 4,380 | 4,370 |
| Validation | 854 | 849 |
| Test | 867 | 882 |

### 3.4 Image preprocessing

The same preprocessing is used in training and in the deployed API:

1. **Convert to grayscale.**
2. **Crop to the brain.** A Gaussian blur, a threshold at 45, and erosion and dilation isolate the brain; the image is cropped to the bounding box of the largest contour. The original image is kept if that contour covers less than 10% of the image.
3. **Enhance contrast with CLAHE** (clip limit 2.0, 8 × 8 tiles).
4. **Pad to a square** with black borders, so the aspect ratio is preserved.
5. **Resize** to 224 × 224 using area interpolation.
6. **Replicate to 3 channels**, because the pretrained ImageNet weights expect RGB input.

### 3.5 Data augmentation (training only)

| Augmentation | Setting |
|---|---|
| Horizontal flip | On |
| Rotation | ±15° |
| Zoom | ±10 % |
| Contrast | ±15 % |
| Brightness | ±10 % |

These were chosen to stay anatomically plausible.

---

## 4. Machine learning models

### 4.1 Architecture

Both models use the same structure:

- an ImageNet-pretrained backbone, without its original classifier
- global average pooling
- dropout (0.4)
- a dense softmax layer with 4 outputs

Each backbone's input normalization is built into the saved model. Both models therefore take raw pixel values from 0 to 255, and the deployed API can serve either one with the same preprocessing code.

- **EfficientNetB0** includes its own normalization layer.
- **For DenseNet121,** a `Rescaling(1/255)` layer followed by a `Normalization` layer with ImageNet mean and standard deviation was added. This was verified to match `keras.applications.densenet.preprocess_input`.

### 4.2 Training procedure (two stages)

**Stage 1: train the classifier head**

| Setting | Value |
|---|---|
| Backbone | Frozen |
| Epochs | 5 |
| Optimizer | Adam, learning rate 1e-3 |

**Stage 2: fine-tune the whole network**

| Setting | Value |
|---|---|
| Backbone | Unfrozen; BatchNorm layers stay frozen for stability |
| Optimizer | Adam, learning rate 1e-4 |
| Learning-rate schedule | ReduceLROnPlateau: factor 0.3 when validation loss stops improving for 3 epochs |
| Early stopping | When validation loss doesn't improve for 7 epochs; the best weights are restored |
| Checkpoints | The best model is saved to Google Drive after every improvement |

**Settings used in both stages**

| Setting | Value |
|---|---|
| Loss | Categorical cross-entropy with label smoothing 0.1 |
| Class weights | Balanced, to compensate for the smaller "no tumor" class after cleaning |
| Batch size | 32 |

**How each model's training ended**

Epoch numbers count stage 1 and stage 2 together.

| | Model 1 (EfficientNetB0) | Model 2 (DenseNet121) |
|---|---|---|
| Maximum epochs | 35 (5 + 30) | 40 (5 + 35) |
| How training ended | Ran all 35 epochs without early stopping; the best was epoch 34 | Early-stopped at epoch 26; the best was epoch 19 |
| Best validation result | Validation loss 0.400 | Validation accuracy 98.0 % |

### 4.3 Evaluation

- **Test-time augmentation (TTA):** each prediction is the average of the model's output on the original image and on its horizontal flip.
- **Reported metrics:**
  - accuracy, with and without TTA
  - per-class precision, recall and F1
  - confusion matrix
  - one-vs-rest ROC curves and macro ROC-AUC
- **Grad-CAM** heatmaps were produced for random test images, to check that the models focus on the lesion rather than on the background or text artifacts.

**Model 1: EfficientNetB0, per-class results (test set of 867 images)**

| Class | Precision | Recall | F1 | Test images |
|---|---|---|---|---|
| Glioma | 97.47 % | 97.47 % | 97.47 % | 237 |
| Meningioma | 99.14 % | 96.23 % | 97.66 % | 239 |
| No tumor | 96.64 % | 96.64 % | 96.64 % | 149 |
| Pituitary | 96.79 % | 99.59 % | 98.17 % | 242 |

**Model 2: DenseNet121, per-class results (test set of 882 images)**

| Class | Precision | Recall | F1 | Test images |
|---|---|---|---|---|
| Glioma | 99.56 % | 94.21 % | 96.82 % | 242 |
| Meningioma | 94.09 % | 98.35 % | 96.18 % | 243 |
| No tumor | 100.00 % | 96.83 % | 98.39 % | 126 |
| Pituitary | 97.47 % | 99.63 % | 98.54 % | 271 |

### 4.4 Training artifacts

The notebooks save the following to Google Drive for the report:

| Artifact | Content |
|---|---|
| Model files | `best_model.keras` and `brain_tumor_<backbone>.keras` |
| `model_info.json` | Class names, input size, preprocessing settings and test scores |
| Test results | `test_report.txt`, `confusion_matrix.png`, `roc_curves.png` |
| Training history | `training_curves.png`, `training_log.csv` (per-epoch log) |
| Figures | `gradcam_examples.png`, `preprocessing_examples.png` |
| `split_counts.csv` | Number of images per class in each split |
| `model_comparison.csv` / `.png` | Model 2 notebook only: comparison with model 1 |

### 4.5 Training notebooks

| Notebook | Purpose |
|---|---|
| `brain_tumor_training.ipynb` | Model 1 (EfficientNetB0); the full pipeline from Drive to evaluation |
| `brain_tumor_training_model2.ipynb` | Model 2 (DenseNet121; ResNet50 or EfficientNetB3 can be chosen in the config cell); adds a side-by-side comparison with model 1 and an ensemble |

Both notebooks now save the data split to `MyDrive/FYP/split.csv` on the first run and reuse it on later runs. This gives every model the identical test set. The fix was made **after** the current models were trained (see [Section 10.1](#101-data-and-model)).

---

## 5. Inference backend (FastAPI)

**Location:** `backend/` (`app.py`, `models.json`, `run.bat`)

### 5.1 API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Server status, the model folder, the models found and those loaded into memory, and whether authentication is enabled |
| `GET` | `/models` | The models available to the frontend: id, display name, description, architecture, test accuracy and which one is the default |
| `POST` | `/predict` | Multipart form with `file` (PNG, JPG, BMP, TIFF or DICOM) and an optional `model_id`. Returns the prediction described below |
| `GET` | `/docs` | Interactive API documentation, generated automatically (Swagger UI) |

The `/predict` response contains:

- tumor type and confidence
- the probability of each of the four classes
- a risk tier
- estimated size in mm
- position (a region name plus x/y coordinates as a percentage of the image)
- the Grad-CAM overlay and the preprocessed image, both as base64 PNG
- the inference time

### 5.2 Features

**Model handling**
- **Automatic model discovery.** Every `*.keras` file in `trained modals/` becomes selectable. Display names, descriptions, accuracy and the default model come from `models.json`.
- **Lazy loading and caching.** Each model is loaded on its first request and then kept in memory. A thread lock prevents the same model from being loaded twice.
- **Grad-CAM layer detection.** The API uses `top_activation` for EfficientNet; for other architectures, it uses the last layer with a spatial output (for example `relu` for DenseNet121 or `conv5_block3_out` for ResNet50). New architectures work without code changes.

**Input handling**
- **DICOM support.** The API reads the pixel data with pydicom, takes the middle slice of multi-frame files, and scales intensity to the 0–255 range.

**Prediction**
- **The same preprocessing as training** (Section 3.4), applied to every upload.
- **Test-time augmentation,** matching the evaluation in the notebooks.

**Derived measurements** (see the limitations in Section 10.2)
- **Position:** the centroid of the strongest Grad-CAM region (activation of at least 0.6) inside the brain mask.
- **Size:** the diameter of a circle with the same area as that region. It is converted to mm by assuming the cropped brain is 140 mm wide (configurable with `BRAIN_WIDTH_MM`).
- **Risk tier:** a rule based on tumor type, estimated size and confidence.

| Tumor type | Risk rule |
|---|---|
| Glioma | High, or Critical if 30 mm or larger |
| Meningioma | Moderate, or High if 30 mm or larger |
| Pituitary | Moderate, or High if 20 mm or larger |
| No tumor | Low, or Moderate if confidence is below 70 % |

**Validation and errors**
- Rejects empty files, files over 25 MB, unreadable images and unknown model ids, each with a clear message.

**Security and configuration**
- **Optional authentication.** When `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set, `/predict` accepts only requests with a valid Supabase session token, which is verified with Supabase Auth.
- **CORS.** Allowed origins are set with `CORS_ORIGINS`; the default is `*`.
- **`run.bat`** always uses the project's own virtual environment, and creates it if it's missing.

### 5.3 Configuration (`backend/.env`, all optional)

| Variable | Default | Purpose |
|---|---|---|
| `MODELS_DIR` | `../trained modals` | Folder with the `.keras` models |
| `MODELS_REGISTRY` | `models.json` | Display metadata for the models |
| `CORS_ORIGINS` | `*` | Frontend origins allowed to call the API |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Not set | Turn on token checking for `/predict` |
| `BRAIN_WIDTH_MM` | `140` | Assumed brain width, used for the size estimate |

---

## 6. Web frontend (React)

**Location:** `MRIFrontend/`

### 6.1 Roles and permissions

| Capability | MRI Technician | Doctor | Patient |
|---|:---:|:---:|:---:|
| Upload an MRI and run AI analysis | ✅ | ✅ | ❌ |
| Choose or switch the AI model | ✅ | ✅ | ❌ |
| Save a result to a patient record | ✅ | ✅ | ❌ |
| Register and search patients | ✅ | ✅ | ❌ |
| View all scans and patients | ✅ | ✅ | ❌ |
| Edit technician notes | ✅ | ✅ | ❌ |
| Re-run a saved scan with another model | ✅ | ✅ | ❌ |
| Write a diagnosis and recommendations; finalize or reopen a report | ❌ | ✅ | ❌ |
| Delete scans and patients | ❌ | ✅ | ❌ |
| View their **own** reports, only after a doctor finalizes them | ❌ | ❌ | ✅ |
| Edit their own profile and change password | ✅ | ✅ | ✅ |

These rules are enforced in two places:

- **In the UI:** role-based navigation and page access guards.
- **In the database:** Row Level Security and triggers (Section 7). The UI is not the only protection.

### 6.2 Pages and features

**Landing page (`/`)**
- Product introduction with feature highlights and a three-step "how it works" section.
- The header shows "Open dashboard" when the user is already signed in.

**Sign in (`/login`)**
- Email and password sign-in.
- "Forgot password" sends a reset link by email.
- Signed-in users are redirected to the dashboard.

**Sign up (`/signup`)**
- A role picker: Patient, Doctor or MRI Technician.
- Full name, email and password; staff also enter their hospital or organization.
- Patients are told to use the email they gave the hospital, so their existing reports are linked automatically.
- Handles projects with email confirmation turned on.

**Dashboard (`/dashboard`)**
- **Staff** see four stat cards: total scans, tumors detected, scans pending review (labelled "Awaiting your review" for doctors), and high-risk cases.
- **Patients** see their number of reports, findings with a tumor, the date of the latest report, and average confidence.
- A recent-scans table; each row opens the full report. Staff also see the patient and review-status columns.

**Upload & Analyze (`/upload`)** (staff only)

*Patient details*
- Look up an existing patient by ID, with autocomplete from the patients list; their details fill in automatically.
- Or enter a new patient's name and email; the patient record is created when the scan is saved.

*Running the analysis*
- **AI model selector:** a dropdown of every model the backend serves, showing each model's architecture, description and test accuracy.
- File upload accepts PNG, JPG and DICOM (`.dcm`), with an image preview.
- Technician notes field.
- Run analysis and Reset buttons, with a re-run option.

*Results*
- Detected class, a risk badge, and a **Grad-CAM heatmap viewer** with a heatmap/original toggle.
- Confidence, estimated size and risk tier.
- Position card and class-probability bars.
- Model name and inference time.

*Saving*
- **Save to patient record** uploads the original file, the preprocessed image and the heatmap to private storage, then creates the scan record.
- If any step fails, the files already uploaded are removed.

**Scan History / My Reports (`/history`)**
- Search by patient name, patient ID, scan ID or tumor type.
- Filter by tumor type, risk level and, for staff, review status.
- **Export the filtered list to CSV.**
- Each card shows type, confidence, size, position, risk and status, and links to the report.
- For patients, the page becomes "My Reports" and lists only their reviewed scans.
- The Patients page links here with the search already filled in.

**Scan report (`/scans/:id`)**

*AI result*
- AI finding with a risk badge.
- Heatmap viewer, loaded through 1-hour signed URLs from private storage.
- Confidence, size and risk; position; and class probabilities.
- A disclaimer that AI output supports, but does not replace, a doctor's diagnosis.

*Patient and scan details*
- **Patient card:** name, patient ID, date of birth and gender; email for staff only.
- **Scan card:** scan ID, date, model, uploader and their role, and review status.
- Technician notes, editable by staff.

*Doctor's review*
- Diagnosis and recommendations fields.
- **Save draft**, then **Finalize report**, which makes the report visible to the patient.
- **Update** or **Reopen** a finalized report.
- Shows who reviewed it and when.

*What patients see*
- A read-only doctor's report, or "Awaiting doctor review".

*Other features*
- **Compare with another model** (staff): re-runs the stored original image through a different model and shows that model's heatmap and probabilities side by side, with an "Agrees" or "Disagrees" badge. The saved result is not changed.
- **Print** with a print-friendly layout.
- **Delete** (doctor only), with a confirmation dialog. It also removes the stored images.

**Patients (`/patients`)** (staff only)
- A searchable table with patient ID, name, email, whether the patient has a linked login, number of scans, and registration date.
- An **Add patient** dialog for name, email, date of birth, gender and phone. Patient IDs such as `PT-00001` are generated automatically, and duplicate emails are rejected.

**Profile (`/profile`)**

*All users*
- Avatar with initials, role and organization.
- Statistics:

  | Role | Statistics shown |
  |---|---|
  | Technician | Scans uploaded, number of patients, days since joining |
  | Doctor | Scans uploaded, reports reviewed, days since joining |
  | Patient | Number of reports, findings with a tumor, days since joining |

- Edit name, phone and organization. Email and role are read-only.
- Patients see their patient ID.
- Change password.

*Staff only: AI model connection*
- The API endpoint, with a **Test connection** button that lists the models found.
- The **default model** used for new analyses.

### 6.3 Shared application features

- **Navigation:** a role-based sidebar on desktop, a scrollable top bar on mobile, the signed-in user's name and role, and sign-out.
- **Error handling:**
  - an "No access" page when a role opens a page it isn't allowed to use
  - a setup notice when Supabase isn't configured
  - an "AI server not reachable" message with a retry button
  - toast notifications for every success and error
- **Data handling:** cached server data with automatic refresh after changes (TanStack Query); routes are code-split per page.
- **Responsive and printable layout,** using the Lovable design system (clinical colour tokens; dark-mode colours are defined).

---

## 7. Database, storage and security (Supabase)

**Migration:** `MRIFrontend/supabase/migrations/20261007000000_init_neuroscan.sql`

### 7.1 Data model

| Table | Key columns |
|---|---|
| `profiles` (one per auth user) | `full_name`, `email`, `role` (`doctor` / `mri_technician` / `patient`), `organization`, `phone` |
| `patients` | `patient_code` (auto `PT-00001`), `user_id` (linked patient login), `full_name`, `email` (unique, case-insensitive), `date_of_birth`, `gender`, `phone`, `created_by` |
| `scans` | `scan_code` (auto `SCN-1001`), `patient_id`, `uploaded_by`, the AI result (`model_id`, `model_name`, `tumor_type`, `confidence`, `probabilities` JSON, `risk`, `size_mm`, `position_*`), file paths (`original_path`, `image_path`, `heatmap_path`), `technician_notes`, `status` (`pending_review` / `reviewed`), `diagnosis`, `recommendations`, `reviewed_by`, `reviewed_at` |

Column check constraints restrict the allowed values of tumor type, risk, confidence and gender.

### 7.2 Server-side rules (triggers and functions)

- **`handle_new_user`** runs on every sign-up:
  - It creates the user's profile, with the role chosen at sign-up.
  - For patients, it links an existing patient record that has the same email, or creates a new one.
- **`guard_scan_review`:**
  - On insert, it records who uploaded the scan and forces the status to "pending review".
  - Only doctors can change review fields. The reviewer and review time are recorded automatically.
- **`protect_profile_role`** stops users from changing their own role from the app.
- **`set_updated_at`** keeps `updated_at` current on all tables.
- **`get_my_role`, `is_staff` and `is_doctor`** are helper functions used by the security policies.

### 7.3 Row Level Security (enforced by the database)

| Table | Staff (doctor, technician) | Patient |
|---|---|---|
| `profiles` | Read all profiles; update their own | Read their own and staff profiles; update their own |
| `patients` | Read, create and update; delete is doctor only | Read and update their own record |
| `scans` | Read, create and update; delete is doctor only | Read **only their own scans with status `reviewed`** |

### 7.4 File storage

- **The `mri-scans` bucket is private,** with a 25 MB file limit.
- **Files are stored per patient and scan:** `<patient-id>/<scan-id>/original.<ext>`, `processed.png` and `heatmap.png`.
- **Images are shown through signed URLs** that expire after 1 hour. There are no public links.
- **Patients can read only the files of their own reviewed scans.** Staff can read and upload; only doctors can delete.

---

## 8. End-to-end workflow

1. **The technician analyzes the scan.** They sign in, open Upload & Analyze, choose the patient and an AI model, upload the MRI, run the analysis, review the heatmap and probabilities, and save. The scan becomes **Pending review**.
2. **The doctor reviews it.** They see the pending count on the dashboard, open the report, can compare with another model, write the diagnosis and recommendations, and click **Finalize report**.
3. **The patient views the report.** They sign up with the email the hospital recorded, so their records are linked automatically. They then see the finalized report, with the image, heatmap, AI result and the doctor's diagnosis, and can print it.

---

## 9. Verification performed

| What was verified | Result |
|---|---|
| **Training notebooks** run end to end on Colab with a T4 GPU | Outputs are saved in the notebooks |
| **Model files load in the API.** Both models load from `trained modals/`, predict, and produce Grad-CAM through `/predict` | Grad-CAM layers: `top_activation` (EfficientNetB0) and `relu` (DenseNet121) |
| **Grad-CAM localizes correctly.** On a synthetic test image with a bright lesion, the heatmap centroid matched where the lesion was placed | — |
| **API error handling** for a non-image file, an unknown model id, and CORS preflight | — |
| **Normalization layers for DenseNet121 and ResNet50** match Keras's own `preprocess_input` | — |
| **Frontend build:** TypeScript type-check passes, the production build succeeds, and every route is served by the development server | — |
| **Supabase:** the migration was applied, all tables are reachable, and Row Level Security blocks unauthenticated reads | — |

There is **no automated test suite.** The checks above were run manually.

---

## 10. Limitations

### 10.1 Data and model

- **One public dataset, with no external validation.** All results come from a single Kaggle dataset of 2D JPG slices. The models have not been tested on scans from another hospital, scanner or protocol. Accuracy on real clinical data is expected to be lower.
- **The split is by image group, not by patient.** The dataset has no patient IDs, so different slices of the same patient may appear in both the training and the test set even after near-duplicate removal. The reported accuracy may therefore be somewhat optimistic.
- **The two models were tested on different test sets.** Because of a file-ordering bug, the second notebook produced a different train/test split, and model 1 had trained on some of model 2's test images. As a result:
  - The two accuracies (97.58 % and 97.39 %) are each valid for their own model, but are **not a direct comparison**.
  - The "Model 1 vs Model 2 vs Ensemble" table in the model 2 notebook is **invalid** and should not be reported.
  - The notebooks have been fixed (they now share `split.csv`), but **both models must be retrained** to get a fair comparison and a valid ensemble.
- **Two of the three model files are identical.** `best_model.keras` and `brain_tumor_EfficientNetB0.keras` contain the same weights, so selecting either gives identical results. Only two genuinely different models exist.
- **Only four classes.** Any other condition, such as metastasis, stroke, multiple sclerosis or a post-surgical change, is forced into one of the four classes.
- **No out-of-distribution detection.** The system always returns a prediction, even for an image that isn't a brain MRI, such as a photo or a CT scan.
- **2D, single-sequence input.** Clinical MRI is 3D and multi-sequence (T1, T2, FLAIR, contrast-enhanced). The model sees one 2D slice. For DICOM files, the API uses only the middle frame.
- **Confidence isn't calibrated.** Label smoothing and test-time augmentation change the score distribution, so a confidence of 94 % doesn't mean a 94 % probability that the diagnosis is correct.
- **Small per-class test sets.** The "no tumor" class has only 126–149 test images, so one misclassification changes its metrics by almost 1 %.

### 10.2 Derived outputs (size, position, risk)

- **Size is an estimate, not a measurement.** It is derived from the area of the Grad-CAM heatmap, using an assumed brain width of 140 mm. Grad-CAM shows where the model looks, not the tumor boundary, and there is no segmentation model. The value should not be read as a tumor dimension.
- **Position is in image coordinates.** It is reported as upper, central or lower and left, midline or right of the image, not as anatomical brain regions. The slice orientation (axial, sagittal or coronal) is unknown. The "Sellar / pituitary region" label is assigned to every pituitary prediction by rule, not detected.
- **The risk tier is a simple rule** combining tumor type, estimated size and confidence. It is not clinically validated and is not a grading system such as WHO tumor grade.
- **The landing page overstates some features.** It mentions "size measurements" and a "clinical-grade workspace", and the feature list says "anatomical position". These describe estimates, and the wording should be softened before any public demonstration.

### 10.3 System and security

- **This is not a medical device.** The system has no regulatory approval and no clinical validation, and it should not be used for diagnosis.
- **Users choose their own role at sign-up.** Anyone can register as a doctor. A real deployment would need an administrator to approve or assign roles.
- **There is no separation between organizations.** All staff can see all patients and scans, whichever hospital they belong to.
- **Uploaded DICOM files are not anonymized.** The original file is stored as uploaded, so DICOM header data (patient name, ID, date of birth and so on) is kept in storage. There is no de-identification step, and no compliance work for HIPAA or GDPR has been done.
- **There is no audit log** of who viewed or changed a record, beyond the uploader and reviewer fields.
- **Development defaults are open.** The inference API's `/predict` accepts unauthenticated requests unless `SUPABASE_URL` is configured, and CORS defaults to allowing all origins.
- **Accounts are linked to patients by email only.** A patient sees their reports only if they sign up with exactly the email that staff entered. A typo prevents the link, and a wrong email could link reports to the wrong person.
- **Password policy is minimal:** passwords need at least 6 characters, and there is no multi-factor authentication.

### 10.4 Engineering and deployment

- **The API runs on CPU only on Windows.** TensorFlow 2.11 and later don't support GPUs on native Windows. A prediction takes about 2–3 seconds, and the first request for each model is slower while it loads.
- **The API is a single process** with no request queue or scaling, so it's suitable for demonstration rather than concurrent clinical use.
- **The frontend is not deployed.** It runs on a local development server; there is no hosting or CI/CD setup.
- **API settings are stored per browser.** The endpoint URL and default model chosen on the Profile page are saved in the browser's local storage, not in the user's account, so they don't carry over to another device.
- **There are no automated unit or end-to-end tests** (see Section 9).

---

## 11. Future work

**Models**
1. **Retrain both models on the shared split** and add an **ensemble** option (the average of both models' predictions) to the API and the model selector.
2. **Use patient-level splitting** with a dataset that has patient IDs, such as Figshare's patient metadata or BraTS.
3. **Add tumor segmentation** (U-Net or nnU-Net on BraTS) to replace the heatmap-based size and position estimates with real measurements.
4. **Add confidence calibration** (temperature scaling) and **out-of-distribution detection**, so the system can reject non-MRI or unusual images.
5. **Validate externally** on an independent dataset, and analyze the misclassified cases with radiologists.
6. **Try higher-resolution backbones,** such as EfficientNetB3 at 300 px.

**System**
7. **Approve staff roles** through an administrator, and separate data by organization.
8. **Remove identifying DICOM header data** before storage, and add an audit log.
9. **Deploy:** host the API with GPU inference, host the frontend, and use environment-based configuration.

---

## 12. How to run

### Prerequisites

- Node.js 20 or later
- Python 3.13, with the backend environment already created in `backend/.venv`
- A Supabase project with the migration applied

### Steps

1. **Start the inference API:**
   ```
   cd E:\FYP\backend
   .\run.bat
   ```
   It serves http://localhost:8000; the interactive API docs are at `/docs`.

2. **Start the frontend:**
   ```
   cd E:\FYP\MRIFrontend
   npm install      (first time only)
   npm run dev
   ```
   It serves http://localhost:5173.

### Supabase setup (one time)

1. Run the migration SQL in the Supabase **SQL Editor**.
2. Put the project URL and the publishable (anon) key in `MRIFrontend/.env`, using `.env.example` as a template.
3. Under **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173`.
4. For testing, optionally turn off **Confirm email** under **Authentication → Providers → Email**.

### Training a model

1. Upload `brain_tumor_dataset.zip` to `MyDrive/FYP/` on Google Drive.
2. Open a notebook with a GPU (T4) runtime and run all cells.
3. Download the resulting `.keras` file into `trained modals/` and restart the API. The new model appears in the model selector automatically.

---

## 13. Repository structure

```
E:\FYP
├── PROJECT_DOCUMENTATION.md          ← this document
├── README.md                         setup notes (training and running)
├── brain_tumor_training.ipynb        Model 1: EfficientNetB0 (Colab)
├── brain_tumor_training_model2.ipynb Model 2: DenseNet121 + comparison (Colab)
├── trained modals/                   trained .keras models served by the API
│   ├── best_model.keras                      EfficientNetB0 (best checkpoint)
│   ├── brain_tumor_EfficientNetB0.keras      EfficientNetB0 (identical weights)
│   └── brain_tumor_DenseNet121.keras         DenseNet121
├── backend/                          FastAPI inference server
│   ├── app.py                        API, preprocessing, Grad-CAM, measurements
│   ├── models.json                   model display names, accuracy, default
│   ├── requirements.txt
│   ├── run.bat                       starts the API with the project's .venv
│   └── .env.example
└── MRIFrontend/                      React web application
    ├── supabase/migrations/          database schema, security policies, storage
    ├── src/
    │   ├── routes/                   pages: landing, login, signup, dashboard, upload,
    │   │                             history, scans/$scanId, patients, profile
    │   ├── components/               AppLayout, ModelSelect, ScanVisuals, ui/ (shadcn)
    │   ├── lib/                      auth, Supabase client, API client, scan queries, types
    │   └── styles.css                design tokens (Lovable theme)
    ├── _lovable_original/            untouched copy of the original Lovable design
    ├── .env.example
    └── package.json
```
