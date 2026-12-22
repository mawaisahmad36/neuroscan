export type TumorType = "Glioma" | "Meningioma" | "Pituitary" | "No tumor";
export type RiskLevel = "Low" | "Moderate" | "High" | "Critical";

export interface ScanResult {
  id: string;
  patientName: string;
  patientId: string;
  date: string;
  tumorType: TumorType;
  confidence: number; // 0-100
  risk: RiskLevel;
  sizeMm: number;
  position: { region: string; x: number; y: number };
  notes?: string;
}

export const mockScans: ScanResult[] = [
  {
    id: "SCN-1042",
    patientName: "Ayesha Khan",
    patientId: "PT-00214",
    date: "2026-05-28",
    tumorType: "Glioma",
    confidence: 87,
    risk: "High",
    sizeMm: 24.6,
    position: { region: "Right frontal lobe", x: 62, y: 38 },
    notes: "Irregular margins, suggest contrast follow-up.",
  },
  {
    id: "SCN-1041",
    patientName: "Daniel Pereira",
    patientId: "PT-00213",
    date: "2026-05-26",
    tumorType: "Meningioma",
    confidence: 92,
    risk: "Moderate",
    sizeMm: 18.2,
    position: { region: "Left parietal lobe", x: 38, y: 42 },
  },
  {
    id: "SCN-1040",
    patientName: "Hira Saleem",
    patientId: "PT-00212",
    date: "2026-05-25",
    tumorType: "No tumor",
    confidence: 96,
    risk: "Low",
    sizeMm: 0,
    position: { region: "—", x: 50, y: 50 },
  },
  {
    id: "SCN-1039",
    patientName: "Marco Rossi",
    patientId: "PT-00211",
    date: "2026-05-22",
    tumorType: "Pituitary",
    confidence: 81,
    risk: "Moderate",
    sizeMm: 11.4,
    position: { region: "Sella turcica", x: 50, y: 58 },
  },
  {
    id: "SCN-1038",
    patientName: "Sara Ahmed",
    patientId: "PT-00210",
    date: "2026-05-20",
    tumorType: "Glioma",
    confidence: 78,
    risk: "Critical",
    sizeMm: 31.0,
    position: { region: "Left temporal lobe", x: 30, y: 55 },
  },
];

export function riskColor(risk: RiskLevel) {
  switch (risk) {
    case "Low": return "bg-success/15 text-success border-success/30";
    case "Moderate": return "bg-warning/15 text-warning-foreground border-warning/40";
    case "High": return "bg-destructive/10 text-destructive border-destructive/30";
    case "Critical": return "bg-destructive text-destructive-foreground border-destructive";
  }
}
