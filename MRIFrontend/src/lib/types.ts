export type Role = "doctor" | "mri_technician" | "patient";
export type TumorType = "Glioma" | "Meningioma" | "Pituitary" | "No tumor";
export type RiskLevel = "Low" | "Moderate" | "High" | "Critical";
export type ScanStatus = "pending_review" | "reviewed";

export const ROLE_LABELS: Record<Role, string> = {
  doctor: "Doctor",
  mri_technician: "MRI Technician",
  patient: "Patient",
};

export const STAFF_ROLES: Role[] = ["doctor", "mri_technician"];

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: Role;
  organization: string | null;
  phone: string | null;
  created_at: string;
}

export interface Patient {
  id: string;
  patient_code: string;
  user_id: string | null;
  full_name: string;
  email: string | null;
  date_of_birth: string | null;
  gender: "male" | "female" | "other" | null;
  phone: string | null;
  created_at: string;
}

export interface Scan {
  id: string;
  scan_code: string;
  patient_id: string;
  uploaded_by: string | null;
  model_id: string;
  model_name: string | null;
  tumor_type: TumorType;
  confidence: number;
  probabilities: Record<string, number>;
  risk: RiskLevel;
  size_mm: number;
  position_region: string | null;
  position_x: number | null;
  position_y: number | null;
  original_path: string | null;
  image_path: string | null;
  heatmap_path: string | null;
  /** AI uncertainty flag and warnings saved with the scan (added by the 20261117 migration). */
  uncertain?: boolean | null;
  warnings?: string[] | null;
  technician_notes: string | null;
  status: ScanStatus;
  diagnosis: string | null;
  recommendations: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  patient?: Pick<Patient, "id" | "patient_code" | "full_name" | "email" | "date_of_birth" | "gender"> | null;
  uploader?: { full_name: string; role: Role } | null;
  reviewer?: { full_name: string } | null;
}

/** Response of the Python inference API (POST /predict). */
export interface AnalysisResult {
  model_id: string;
  model_name: string;
  tumor_type: TumorType;
  class_key: string;
  confidence: number;
  probabilities: Record<string, number>;
  risk: RiskLevel;
  /** 0 when there is no tumor or the size could not be estimated reliably (see size_note). */
  size_mm: number;
  /** x / y (% of the image) are null when there is no tumor. */
  position: { region: string; x: number | null; y: number | null };
  /** True when confidence is low or the ensemble's models disagree. */
  uncertain?: boolean;
  warnings?: string[];
  /** Why no size is given for a tumor (heatmap too diffuse / no clear outline). */
  size_note?: string | null;
  heatmap_png: string;
  processed_png: string;
  inference_ms: number;
}

export interface ModelInfo {
  id: string;
  kind?: "single" | "ensemble";
  name: string;
  description: string;
  architecture: string;
  test_accuracy: number | null;
  default: boolean;
}
