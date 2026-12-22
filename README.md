# NeuroScan: brain tumor MRI classification

NeuroScan is a final-year project that classifies brain MRI scans as **glioma**, **meningioma**, **pituitary tumor** or **no tumor**. Each prediction comes with a Grad-CAM heatmap of the region the model looked at. A web app lets an MRI technician upload a scan, a doctor review the AI result and write a report, and the patient read their finalized report.

> **Not a medical device.** NeuroScan is for research and education. Its predictions, size estimates and risk tiers are meant to support a doctor's review, never to replace a diagnosis.

## Results

All models were tested on the same 867 held-out images. The split is leak-free: near-duplicate images never appear in both the training and the test set.

| Model | Input size | Test accuracy | 95% CI | Macro F1 | Macro ROC-AUC |
|---|---|---|---|---|---|
| **Ensemble of the 3 models below** (default) | — | **98.85%** | 98.0–99.5% | 98.83% | — |
| ConvNeXt-Tiny, fine-tuned | 288 px | 98.96% | 98.3–99.5% | 98.93% | 0.998 |
| EfficientNetV2-S, fine-tuned | 384 px | 98.96% | 98.3–99.5% | 98.96% | 0.997 |
| EfficientNetB0 | 224 px | 98.15% | 97.2–99.1% | 98.16% | 0.999 |

The three strongest models are statistically tied (McNemar's test, p = 1.0). The ensemble is the default because its weights were chosen on the validation set, not the test set. All accuracies use test-time augmentation (the image plus its horizontal flip).

The repo also contains two older models trained on an earlier split: `best_model.keras` (EfficientNetB0) and `brain_tumor_DenseNet121.keras`. Their scores can't be compared with the table above, so the app hides them.

## Features

- **Upload and analyze:** PNG, JPG or DICOM. Pick any model, or the ensemble.
- **Explainable output:** class probabilities, confidence, a Grad-CAM heatmap with the tumor outline, and estimated size, position and risk tier. A size is only shown when the estimate is reliable.
- **Second opinion:** re-run a saved scan with a different model and compare the results.
- **Three roles,** enforced by Supabase row-level security:

  | Role | Can do |
  |---|---|
  | MRI Technician | Upload scans, run the AI, save scans to patient records, add notes |
  | Doctor | Everything a technician can, plus review scans, write a diagnosis and finalize reports |
  | Patient | Read their own finalized reports, and print them |

- **Staff sign-up code:** doctor and technician accounts need an access code. Everyone else signs up as a patient.

## Screenshots

<table>
  <tr>
    <td width="45%"><img src="docs/screenshots/scan-result.jpg" alt="AI result for a scan: Grad-CAM heatmap over a sagittal MRI, 92.3% confidence for no tumor, low risk, and the probability of each class"></td>
    <td width="55%"><img src="docs/screenshots/landing.jpg" alt="NeuroScan landing page with the headline 'Brain tumor detection, in seconds' and the ensemble's test results"></td>
  </tr>
  <tr>
    <td align="center"><b>AI result:</b> Grad-CAM heatmap, confidence, risk and class probabilities</td>
    <td align="center"><b>Landing page</b></td>
  </tr>
</table>

**Scan history:** search and filter saved scans, see each scan's review status, and export to CSV.

<img src="docs/screenshots/scan-history.jpg" alt="Scan history list with three scans, showing tumor type, confidence, size, position, risk and review status">

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/upload-tour.jpg" alt="Upload and Analyze page with the guided tour open at step 1 of 6, explaining the patient fields"></td>
    <td width="50%"><img src="docs/screenshots/signup.jpg" alt="Sign-up page where the user chooses to be a patient, a doctor or an MRI technician"></td>
  </tr>
  <tr>
    <td align="center"><b>Upload & Analyze</b>, with the built-in guided tour</td>
    <td align="center"><b>Sign-up</b> with a role choice</td>
  </tr>
</table>

The screenshots use demo patients only.

## How it works

```
React frontend  ──── image ────►  FastAPI backend  ──►  Keras models
(MRIFrontend/)  ◄── result ─────  (backend/)            (trained modals/)
      │
      └──── logins, patient records, saved scans ────►  Supabase
```

1. **Preprocessing:** the image is converted to grayscale, cropped to the brain, contrast-enhanced with CLAHE, padded to a square and resized. The backend uses exactly the same steps as the training notebooks.
2. **Prediction:** each model is a pretrained ImageNet backbone fine-tuned for 4 classes. Outputs are temperature-calibrated and averaged over the image and its flip.
3. **Explanation:** Grad-CAM shows where the model looked. For the ensemble, the members' heatmaps are combined so that an area stays highlighted only where every model agrees.

The backend's [README](backend/README.md) explains the size, position and risk estimates in detail.

## Repository layout

| Path | Contents |
|---|---|
| [`MRIFrontend/`](MRIFrontend/) | React 19 web app: Vite, TanStack Router, Tailwind CSS, shadcn/ui and Supabase. [README](MRIFrontend/README.md) |
| [`MRIFrontend/supabase/migrations/`](MRIFrontend/supabase/migrations/) | SQL for the database tables, roles, security rules and storage bucket |
| [`backend/`](backend/) | FastAPI inference server: prediction, Grad-CAM and model switching. [README](backend/README.md) |
| [`trained modals/`](trained%20modals/) | Trained `.keras` models (stored with Git LFS), each with a `.json` file of settings and test scores, plus `ensemble.json` |
| `brain_tumor_training.ipynb` | Colab notebook that trains EfficientNetB0: duplicate removal, leak-free split, preprocessing, Grad-CAM |
| `brain_tumor_training_finetune.ipynb` | Colab notebook that fine-tunes the larger backbones (EfficientNetV2-S, ConvNeXt-Tiny and others) |
| `brain_tumor_compare_ensemble.ipynb` | Compares the models on the same test images and builds the ensemble |
| `brain_tumor_training_model2.ipynb`, `brain_tumor_recover_model1.ipynb` | Earlier training runs, kept for reference |
| [`TRAINING.md`](TRAINING.md) | Step-by-step guide to retraining the models on Google Colab |
| `PROJECT_DOCUMENTATION.md`, `final Fyp Documentation*.docx` | Full project report |

## Getting started

### Prerequisites

- [Git LFS](https://git-lfs.com), needed to download the models
- Python 3 (64-bit) for the backend
- Node.js 20 or newer for the frontend
- A free [Supabase](https://supabase.com) project

### 1. Clone the repo with the models

```bash
git lfs install
git clone https://github.com/mawaisahmad36/neuroscan.git
cd neuroscan
```

The `.keras` files in `trained modals/` should total about 380 MB. If each one is only a few hundred bytes, Git LFS wasn't installed when you cloned. Run `git lfs pull` to download the real files.

### 2. Start the AI backend

On Windows:

```bat
cd backend
run.bat
```

`run.bat` creates a virtual environment and installs the requirements on its first run.

On macOS or Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --port 8000
```

Open <http://localhost:8000/health> to check that the server found the models. No configuration is needed. [`backend/.env.example`](backend/.env.example) lists the optional settings.

### 3. Set up Supabase

1. Create a Supabase project.
2. In the **SQL Editor**, run the two files in `MRIFrontend/supabase/migrations/`, oldest first.
3. Copy the **Project URL** and the **anon public** key from **Project Settings → API**.

The frontend's [README](MRIFrontend/README.md#1-supabase-do-this-once) covers the details, including how to read the staff sign-up code.

### 4. Start the frontend

In a second terminal:

```bash
cd MRIFrontend
cp .env.example .env    # on Windows: copy .env.example .env
npm install
npm run dev
```

Paste your Supabase URL and anon key into `.env`, then open <http://localhost:5173>.

### 5. Try the workflow

1. Sign up as an MRI Technician, upload an MRI, run the analysis and save it to a patient record.
2. Sign up as a Doctor, open the scan from the dashboard and finalize the report.
3. Sign up as a Patient with the email from step 1. The report appears under **My Reports**.

## Dataset and training

The models were trained on the [Brain Tumor MRI Dataset](https://www.kaggle.com/datasets/masoudnickparvar/brain-tumor-mri-dataset) by Masoud Nickparvar on Kaggle. The dataset isn't included in this repo; download it from Kaggle.

Before splitting, duplicate images were removed using perceptual hashing. The dataset's own train/test split was replaced with a 70/15/15 grouped split, because the original has duplicates across its two sides. That makes these scores slightly lower than results that skip this step, but they are honest.

To retrain or add models, follow [TRAINING.md](TRAINING.md). Any `.keras` file you copy into `trained modals/` appears in the app's model selector automatically.

## License

This project is released under the [MIT License](LICENSE). The license covers the code, notebooks and trained models in this repo. It does not cover the Kaggle dataset, which has its own terms.
