import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dataUrlToBlob, fetchModels } from "@/lib/api";
import { SCAN_BUCKET, supabase } from "@/lib/supabase";
import type { AnalysisResult, Patient, RiskLevel, Scan, ScanStatus } from "@/lib/types";

export function riskColor(risk: RiskLevel) {
  switch (risk) {
    case "Low": return "bg-success/15 text-success border-success/30";
    case "Moderate": return "bg-warning/15 text-warning-foreground border-warning/40";
    case "High": return "bg-destructive/10 text-destructive border-destructive/30";
    case "Critical": return "bg-destructive text-destructive-foreground border-destructive";
  }
}

export function statusColor(status: ScanStatus) {
  return status === "reviewed"
    ? "bg-success/15 text-success border-success/30"
    : "bg-primary/10 text-primary border-primary/30";
}

export const STATUS_LABELS: Record<ScanStatus, string> = {
  pending_review: "Pending review",
  reviewed: "Reviewed",
};

export function formatDate(iso: string | null | undefined) {
  return iso ? iso.slice(0, 10) : "—";
}

const SCAN_SELECT =
  "*, patient:patients(id, patient_code, full_name, email, date_of_birth, gender), " +
  "uploader:profiles!scans_uploaded_by_fkey(full_name, role), reviewer:profiles!scans_reviewed_by_fkey(full_name)";

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

// ------------------------------------------------------------------ queries
/** All scans visible to the current user (RLS: staff see all, patients see their reviewed reports). */
export function useScans() {
  return useQuery({
    queryKey: ["scans"],
    queryFn: async () =>
      unwrap(await supabase.from("scans").select(SCAN_SELECT).order("created_at", { ascending: false })) as unknown as Scan[],
  });
}

export function useScan(id: string) {
  return useQuery({
    queryKey: ["scans", id],
    queryFn: async () => unwrap(await supabase.from("scans").select(SCAN_SELECT).eq("id", id).maybeSingle()) as unknown as Scan | null,
  });
}

export function usePatients() {
  return useQuery({
    queryKey: ["patients"],
    queryFn: async () =>
      unwrap(await supabase.from("patients").select("*, scans(count)").order("created_at", { ascending: false })) as
        (Patient & { scans: { count: number }[] })[],
  });
}

/** Short-lived signed URLs for files in the private bucket. */
export function useSignedUrls(paths: (string | null | undefined)[]) {
  const valid = paths.filter((p): p is string => Boolean(p));
  return useQuery({
    queryKey: ["signed-urls", ...valid],
    enabled: valid.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const data = unwrap(await supabase.storage.from(SCAN_BUCKET).createSignedUrls(valid, 3600));
      return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl])) as Record<string, string>;
    },
  });
}

export function useModels() {
  return useQuery({ queryKey: ["models"], queryFn: fetchModels, retry: 1, staleTime: 60_000 });
}

// ------------------------------------------------------------------ mutations
export interface PatientInput {
  patientCode: string;
  fullName: string;
  email: string;
}

async function resolvePatient({ patientCode, fullName, email }: PatientInput): Promise<Patient> {
  const code = patientCode.trim().toUpperCase();
  if (code) {
    const found = unwrap(await supabase.from("patients").select("*").eq("patient_code", code).maybeSingle()) as Patient | null;
    if (!found) throw new Error(`No patient with ID ${code}. Leave the ID empty to register a new patient.`);
    return found;
  }
  const mail = email.trim().toLowerCase();
  if (mail) {
    const found = unwrap(await supabase.from("patients").select("*").ilike("email", mail).maybeSingle()) as Patient | null;
    if (found) return found;
  }
  if (!fullName.trim()) throw new Error("Enter the patient's name (or an existing patient ID).");
  return unwrap(
    await supabase.from("patients").insert({ full_name: fullName.trim(), email: mail || null }).select("*").single(),
  ) as Patient;
}

export function useCreatePatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<Patient> & { full_name: string }) =>
      unwrap(await supabase.from("patients").insert(input).select("*").single()) as Patient,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["patients"] }),
  });
}

export function useSaveScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, result, patient, notes }: {
      file: File;
      result: AnalysisResult;
      patient: PatientInput;
      notes: string;
    }) => {
      const p = await resolvePatient(patient);
      const id = crypto.randomUUID();
      const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "bin";
      const folder = `${p.id}/${id}`;
      const files = [
        { path: `${folder}/original.${ext}`, body: file as Blob },
        { path: `${folder}/processed.png`, body: await dataUrlToBlob(result.processed_png) },
        { path: `${folder}/heatmap.png`, body: await dataUrlToBlob(result.heatmap_png) },
      ];

      const storage = supabase.storage.from(SCAN_BUCKET);
      for (const f of files) {
        const { error } = await storage.upload(f.path, f.body, { upsert: false, contentType: f.body.type || undefined });
        if (error) {
          await storage.remove(files.map((x) => x.path));
          throw new Error(`Upload failed: ${error.message}`);
        }
      }

      const row = {
        id,
        patient_id: p.id,
        model_id: result.model_id,
        model_name: result.model_name,
        tumor_type: result.tumor_type,
        confidence: result.confidence,
        probabilities: result.probabilities,
        risk: result.risk,
        size_mm: result.size_mm,
        position_region: result.position.region,
        position_x: result.position.x,
        position_y: result.position.y,
        original_path: files[0].path,
        image_path: files[1].path,
        heatmap_path: files[2].path,
        technician_notes: notes.trim() || null,
      };
      const insert = (values: Record<string, unknown>) =>
        supabase.from("scans").insert(values).select("id, scan_code").single();

      let warningsSaved = true;
      let { data, error } = await insert({ ...row, uncertain: Boolean(result.uncertain), warnings: result.warnings ?? [] });
      // Database without the 20261117 migration: save without the warnings rather than failing
      if (error && /uncertain|warnings/i.test(error.message) && /column|schema/i.test(error.message)) {
        warningsSaved = false;
        ({ data, error } = await insert(row));
      }
      if (error) {
        await storage.remove(files.map((x) => x.path));
        throw new Error(error.message);
      }
      return { ...(data as { id: string; scan_code: string }), warningsSaved };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scans"] });
      qc.invalidateQueries({ queryKey: ["patients"] });
    },
  });
}

export function useUpdateScan(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Scan, "status" | "diagnosis" | "recommendations" | "technician_notes">>) =>
      unwrap(await supabase.from("scans").update(patch).eq("id", id).select("id").single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scans"] }),
  });
}

export function useDeleteScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scan: Scan) => {
      const paths = [scan.original_path, scan.image_path, scan.heatmap_path].filter((p): p is string => Boolean(p));
      unwrap(await supabase.from("scans").delete().eq("id", scan.id).select("id"));
      if (paths.length) await supabase.storage.from(SCAN_BUCKET).remove(paths);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scans"] });
      qc.invalidateQueries({ queryKey: ["patients"] });
    },
  });
}

/** Download the original file of a saved scan (used to re-run it through another model). */
export async function downloadScanFile(path: string) {
  return unwrap(await supabase.storage.from(SCAN_BUCKET).download(path)) as Blob;
}

export function exportScansCsv(scans: Scan[]) {
  const header = ["Scan ID", "Date", "Patient ID", "Patient", "Type", "Confidence %", "Risk", "Size mm", "Position", "Status", "Model", "AI warnings", "Diagnosis"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = scans.map((s) => [
    s.scan_code, formatDate(s.created_at), s.patient?.patient_code, s.patient?.full_name, s.tumor_type,
    // size 0 means "no tumor" or "not estimated": leave the cell empty instead of writing 0 mm
    s.confidence, s.risk, Number(s.size_mm) > 0 ? s.size_mm : "", s.position_region, STATUS_LABELS[s.status], s.model_name,
    (s.warnings ?? []).join(" | "), s.diagnosis,
  ]);
  const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `neuroscan-scans-${formatDate(new Date().toISOString())}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}
