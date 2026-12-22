# NeuroScan frontend

This is the React frontend for the brain tumor MRI project. It uses the Lovable design, implemented with:

- Vite and React 19
- TanStack Router and React Query
- Tailwind CSS v4 and shadcn/ui
- Supabase for login, the database and file storage

The AI predictions come from the Python backend in `../backend`, which serves the trained `.keras` models.

## What each role can do

| Role | What they can do |
|---|---|
| **MRI Technician** | Upload an MRI, **choose the AI model**, run the analysis, save the scan to a patient record, add technician notes, compare the scan with another model |
| **Doctor** | Everything the technician can do, plus review scans, write a diagnosis and recommendations, **finalize the report**, reopen reports, delete scans |
| **Patient** | See **their own reports** after a doctor has finalized them: AI finding, heatmap, diagnosis and recommendations. They can also print a report |

Here is how a scan moves through the system:

1. A technician or doctor uploads the MRI. The scan is saved with the status `Pending review`.
2. A doctor reviews it and clicks **Finalize report**. The status changes to `Reviewed`.
3. The patient can now see the report under **My Reports**.

## Pages

| Route | Page | Who can open it |
|---|---|---|
| `/` | Landing page | Everyone |
| `/login`, `/signup` | Sign in, and sign up with a role choice | Everyone |
| `/dashboard` | Stats and recent scans (or recent reports, for patients) | Signed-in users |
| `/upload` | Upload & Analyze, with the model switcher | Doctor, Technician |
| `/history` | Scan History (shown as My Reports for patients), with search, filters and CSV export | Signed-in users |
| `/scans/:id` | Report page: heatmap, probabilities, doctor review, model comparison, print | Signed-in users (patients only see their own reviewed scans) |
| `/patients` | Patient list and Add patient | Doctor, Technician |
| `/profile` | Account details, AI server URL, default model, password change | Signed-in users |

## Setup

### 1. Supabase (do this once)

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor**, paste the whole of `supabase/migrations/20261007000000_init_neuroscan.sql`, and click **Run**. This creates:
   - the tables, the roles and the row-level security rules
   - the sign-up trigger that creates each user's profile
   - the private `mri-scans` storage bucket

   If you prefer the Supabase CLI, run these three commands instead:

   ```
   npx supabase init
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   Then run `supabase/migrations/20261117000000_scan_warnings_staff_code.sql` the same way. It:
   - stores the AI's uncertainty warnings with each scan, so the reviewing doctor sees them
   - requires a **staff access code** to sign up as a doctor or MRI technician. Without the right code, the account is created as a patient. Read the generated code with `select value from public.app_settings where key = 'staff_signup_code';`
3. For quick local testing, go to **Authentication → Providers → Email** and turn off **Confirm email** so new accounts can sign in immediately. Leave it on for a real deployment.
4. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.

### 2. Frontend

```bash
cd E:\FYP\MRIFrontend
copy .env.example .env      # then paste your Supabase URL and anon key into .env
npm install
npm run dev                  # http://localhost:5173
```

### 3. AI backend (in a second terminal)

```bash
cd E:\FYP\backend
.\run.bat
```

See `../backend/README.md` for details.

### 4. Try it

1. Sign up as a **Doctor** and as an **MRI Technician**, entering the staff access code. Use two browsers, or a private window for the second account.
2. As the technician, go to **Upload & Analyze**:
   - pick a model
   - enter the patient's name and email
   - upload an MRI image and click **Run analysis**
   - click **Save to patient record**
3. As the doctor, open the scan from the **Dashboard**, write a diagnosis, and click **Finalize report**.
4. Sign up as a **Patient** using the email you entered in step 2. The finalized report appears under **My Reports**.

## Switching models

Every `.keras` file in `E:\FYP\trained modals` automatically appears in the model dropdown. You can switch models in three places:

- **Upload & Analyze**: the model used for the new scan
- **Scan report → Compare with another model**: a second opinion on a saved scan
- **Profile → Default model**: the model that is selected by default

To add a model, copy its `.keras` file into `trained modals`. You can also give it a display name in `backend/models.json`.

## Notes

- **Role at sign-up:** doctor and technician accounts need the staff access code, which the database checks at sign-up. Anyone else becomes a patient. You can also set roles in the Supabase dashboard (Table Editor → `profiles` → `role`). Users can't change their own role; a database trigger blocks it.
- **Lovable original:** the unmodified Lovable code is kept in `_lovable_original/` for reference. It isn't used by the app.
- **AI output:** the tumor size and position are estimates derived from the Grad-CAM heatmap, and the risk tier is rule-based. The UI labels them that way. They support a doctor's review; they are not a diagnosis.
