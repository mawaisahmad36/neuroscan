/** Guided-tour steps. `target` matches a `data-tour` attribute; steps whose element is not on screen are skipped. */
export interface TourStep {
  target?: string;
  title: string;
  body: string;
}

// ------------------------------------------------------------------ app tour (first sign-in, or "Take the tour")
export function appTour(role: "doctor" | "mri_technician" | "patient" | null, name?: string): TourStep[] {
  const hello: TourStep = {
    title: `Welcome to NeuroScan${name ? `, ${name.split(" ")[0]}` : ""}`,
    body: "This short tour shows what each part of the app does. Use Next and Back to move, or Skip to close it. You can replay it any time.",
  };
  const end: TourStep[] = [
    { target: "page-guide", title: "Page guide", body: "Every page has this button. It walks you through the buttons on that page, one at a time." },
    { target: "tour-restart", title: "Replay the tour", body: "Click here to see this tour again." },
    { target: "sign-out", title: "Sign out", body: "Sign out when you are finished, especially on a shared computer." },
  ];
  if (role === "patient") {
    return [
      hello,
      { target: "nav-dashboard", title: "Dashboard", body: "Your number of reports, any findings with a tumor, and your latest reports at a glance." },
      { target: "nav-history", title: "My Reports", body: "Reports appear here after a doctor has reviewed and finalized them. Open one to see your scan, the AI heatmap, the result and the doctor's diagnosis. Use Print to keep a copy." },
      { target: "nav-about-ai", title: "About the AI", body: "How the AI was built and tested, what each number on your report means, and what the AI cannot do." },
      { target: "nav-profile", title: "Profile", body: "Update your name and phone number, see your patient ID and change your password." },
      ...end,
    ];
  }
  const doctor = role === "doctor";
  return [
    hello,
    { target: "nav-dashboard", title: "Dashboard", body: `Totals for all scans, tumors found, ${doctor ? "scans awaiting your review" : "scans pending review"} and high-risk cases. Click the Pending review card to open just those scans.` },
    { target: "nav-upload", title: "Upload & Analyze", body: "Choose or register a patient, pick an AI model, drop in an MRI (PNG, JPG or DICOM) and press Run analysis. Check the heatmap and probabilities, then Save to patient record." },
    { target: "nav-history", title: "Scan History", body: doctor
        ? "Every saved scan. Search, filter and export to CSV. Open a Pending review scan to write the diagnosis and press Finalize report, which makes it visible to the patient."
        : "Every saved scan. Search, filter by type, risk or status, and export to CSV. Click a scan to open its full report." },
    { target: "nav-patients", title: "Patients", body: "Search all patients or press Add patient to register someone before their scan. Patient IDs are created automatically." },
    { target: "nav-about-ai", title: "About the AI", body: "Dataset, preprocessing, training, each model's accuracy and AUC, what every output means, and the limitations." },
    { target: "nav-profile", title: "Profile", body: "Edit your details, change your password, test the connection to the AI server and choose the default model." },
    ...end,
  ];
}

// ------------------------------------------------------------------ page guides
export function dashboardTour(isStaff: boolean): TourStep[] {
  return [
    { target: "dash-stats", title: "Summary cards", body: isStaff
        ? "Live totals. Pending review opens the scan history filtered to scans that still need a doctor."
        : "Your number of reports, findings with a tumor, the date of your latest report and the average AI confidence." },
    { target: "dash-new", title: "New scan", body: "Shortcut to Upload & Analyze." },
    { target: "dash-recent", title: isStaff ? "Recent scans" : "Recent reports", body: "The latest entries. Click a row to open the full report." },
  ];
}

export const UPLOAD_TOUR: TourStep[] = [
  { target: "up-patient", title: "1. Patient", body: "Type an existing patient ID (suggestions appear) to fill in their details, or leave it empty and enter a name to register a new patient. The email lets the patient see their report later." },
  { target: "up-model", title: "2. AI model", body: "The ensemble is recommended: it combines three models and warns you when they disagree. Single models are faster." },
  { target: "up-file", title: "3. MRI image", body: "Click to browse or drag a file here. PNG, JPG and DICOM (.dcm) up to 25 MB." },
  { target: "up-notes", title: "4. Notes", body: "Optional notes for the doctor: sequence, contrast, anything unusual." },
  { target: "up-run", title: "5. Run analysis", body: "Sends the image to the AI server. Reset clears the form to start a new scan." },
  { target: "up-results", title: "Results", body: "The predicted class, risk, heatmap (click it to enlarge), confidence, estimated size, position and the probability of every class. Yellow boxes are warnings to check carefully." },
  { target: "up-save", title: "Save", body: "Stores the images and the result in the patient's record with status Pending review, so a doctor can review it." },
];

export function historyTour(isStaff: boolean): TourStep[] {
  return [
    { target: "hist-search", title: "Search", body: isStaff ? "Search by patient name, patient ID, scan number or tumor type." : "Search by scan number or tumor type." },
    { target: "hist-filter", title: "Filter", body: isStaff ? "Narrow the list by tumor type, risk level or review status." : "Narrow the list by tumor type or risk level." },
    { target: "hist-export", title: "Export", body: "Downloads the filtered list as a CSV file for Excel." },
    { target: "hist-list", title: "Scans", body: isStaff
        ? "Each card shows the result, risk and review status. An Uncertain badge means the AI flagged the result for a careful look. Click a card to open the report."
        : "Each card is one finalized report. Click it to open the full report." },
  ];
}

export const PATIENTS_TOUR: TourStep[] = [
  { target: "pat-search", title: "Search", body: "Find a patient by name, patient ID or email." },
  { target: "pat-add", title: "Add patient", body: "Register a new patient. A patient ID like PT-00001 is created automatically; the email links their account when they sign up." },
  { target: "pat-table", title: "Patient list", body: "Shows whether each patient has a login and how many scans they have. Click a row to see their scans." },
];

export function reportTour(isStaff: boolean, isDoctor: boolean): TourStep[] {
  return [
    { target: "rep-viewer", title: "Heatmap", body: "Red areas are where the AI looked most; the white outline is the region it measured. Switch to Original to see the plain scan, or click the image to enlarge it." },
    { target: "rep-stats", title: "Key numbers", body: "Confidence is the calibrated probability of the predicted class. Size is a rough estimate and is left out when it cannot be measured reliably. Risk is a simple rule, not a clinical grade." },
    { target: "rep-probs", title: "Class probabilities", body: "How likely the AI thinks each of the four classes is. A close second choice means the result needs extra care." },
    ...(isStaff ? [{ target: "rep-compare", title: "Compare with another model", body: "Runs this scan through a different model as a second opinion. It shows Agrees or Disagrees, and the saved result is not changed." }] : []),
    { target: "rep-review", title: isDoctor ? "Doctor's review" : "Doctor's report", body: isDoctor
        ? "Write the diagnosis and recommendations. Save draft keeps it private; Finalize report makes it visible to the patient. You can reopen it later."
        : isStaff ? "The doctor's diagnosis appears here once the report is finalized." : "Your doctor's diagnosis and recommendations." },
    { target: "rep-actions", title: isDoctor ? "Print and delete" : "Print", body: isDoctor ? "Print a clean copy of the report, or delete the scan and its images permanently." : "Print a clean copy of the report or save it as a PDF." },
  ];
}

export function profileTour(isStaff: boolean): TourStep[] {
  return [
    { target: "prof-details", title: "Your details", body: "Edit your name, phone" + (isStaff ? " and organization" : "") + ". Email and role cannot be changed here." },
    ...(isStaff ? [{ target: "prof-api", title: "AI model connection", body: "The address of the AI server. The plug button tests the connection and lists the models found. The default model is preselected on Upload & Analyze." }] : []),
    { target: "prof-save", title: "Save changes", body: "Saves your details" + (isStaff ? " and AI settings" : "") + "." },
    { target: "prof-password", title: "Change password", body: "Enter a new password of at least 6 characters and press Update." },
  ];
}

export const ABOUT_AI_TOUR: TourStep[] = [
  { target: "ai-headline", title: "Headline results", body: "Accuracy and AUC of the recommended ensemble on 867 test images it never saw during training." },
  { target: "ai-tabs", title: "Sections", body: "Switch between the dataset, preprocessing and training, results per model, what each output means, and the limitations." },
];
