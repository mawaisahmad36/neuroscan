import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Brain, Upload as UploadIcon, Loader2, Ruler, MapPin, ShieldAlert, Sparkles, RotateCcw, Cpu, Save, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { UPLOAD_TOUR } from "@/lib/tours";
import { ModelSelect } from "@/components/ModelSelect";
import { HeatmapViewer, ProbabilityBars, Stat, WarningBox, hasPosition, sizeLabel } from "@/components/ScanVisuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analyzeScan } from "@/lib/api";
import { riskColor, usePatients, useSaveScan } from "@/lib/scans";
import type { AnalysisResult } from "@/lib/types";

const MAX_UPLOAD_MB = 25; // same limit as the backend and the storage bucket

export const Route = createFileRoute("/upload")({
  head: () => ({ meta: [{ title: "Upload & Analyze — NeuroScan" }] }),
  component: UploadPage,
});

function UploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [modelId, setModelId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [patientId, setPatientId] = useState("");
  const [patientEmail, setPatientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [dragging, setDragging] = useState(false);

  const { data: patients = [] } = usePatients();
  const saveScan = useSaveScan();

  // Existing patient picked by ID: fill in their details
  const existing = patients.find((p) => p.patient_code.toUpperCase() === patientId.trim().toUpperCase());
  useEffect(() => {
    if (existing) {
      setPatientName(existing.full_name);
      setPatientEmail(existing.email ?? "");
    }
  }, [existing]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Warn before closing / reloading the tab while an analysis is unsaved or still running
  const unsaved = loading || (!!result && !saveScan.isSuccess);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const onFile = (f: File | null) => {
    // dropped files bypass the input's accept filter
    if (f && !f.type.startsWith("image/") && f.type !== "application/dicom" && !/\.(dcm|dicom)$/i.test(f.name)) {
      toast.error("Unsupported file", { description: "Upload a PNG, JPG or DICOM (.dcm) MRI image." });
      return;
    }
    if (f && f.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast.error("File too large", { description: `The maximum size is ${MAX_UPLOAD_MB} MB.` });
      return;
    }
    setFile(f);
    setResult(null);
    // Browsers can't render DICOM; the preprocessed image from the API is shown after analysis
    const renderable = f && f.type.startsWith("image/") && !/\.(dcm|dicom)$/i.test(f.name);
    setPreview(renderable ? URL.createObjectURL(f) : null);
  };

  const analyze = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const res = await analyzeScan(file, file.name, modelId || undefined);
      setResult(res);
      setShowHeatmap(true);
    } catch (err) {
      toast.error("Analysis failed", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  };

  const save = () => {
    if (!file || !result) return;
    saveScan.mutate(
      { file, result, notes, patient: { patientCode: patientId, fullName: patientName, email: patientEmail } },
      {
        onSuccess: (scan) => {
          toast.success(`Saved ${scan.scan_code}`, { description: "The scan is now waiting for doctor review." });
          if (!scan.warningsSaved && result.warnings?.length) {
            toast.warning("AI warnings were not saved", {
              description: "Run the database migration supabase/migrations/20261117000000_scan_warnings_staff_code.sql to store them with each scan.",
            });
          }
          navigate({ to: "/scans/$scanId", params: { scanId: scan.id } });
        },
        onError: (err) => toast.error("Could not save", { description: err.message }),
      },
    );
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setNotes("");
  };

  return (
    <AppLayout title="Upload & Analyze" subtitle="Upload an MRI scan and run AI inference" allow={["doctor", "mri_technician"]} tour={UPLOAD_TOUR}>
      <div className="grid lg:grid-cols-2 gap-6">
        {/* LEFT: upload */}
        <div className="rounded-xl border border-border bg-card p-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <h2 className="font-semibold">Patient & scan</h2>
          <div className="mt-4 grid grid-cols-2 gap-3" data-tour="up-patient">
            <div className="space-y-1.5">
              <Label htmlFor="pname">Patient name</Label>
              <Input id="pname" value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="John Doe" disabled={!!existing} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pid">Patient ID</Label>
              <Input id="pid" list="patient-codes" value={patientId} onChange={(e) => setPatientId(e.target.value)} placeholder="New patient" />
              <datalist id="patient-codes">
                {patients.map((p) => <option key={p.id} value={p.patient_code}>{p.full_name}</option>)}
              </datalist>
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="pemail">Patient email <span className="text-muted-foreground font-normal">(optional — lets the patient see their report)</span></Label>
              <Input id="pemail" type="email" value={patientEmail} onChange={(e) => setPatientEmail(e.target.value)} placeholder="patient@email.com" disabled={!!existing} />
            </div>
          </div>
          {existing && (
            <p className="mt-2 text-xs text-success flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5" /> Existing patient: {existing.full_name}
            </p>
          )}

          <Label className="mt-6 block" htmlFor="model">AI model</Label>
          <div className="mt-2" data-tour="up-model">
            <ModelSelect id="model" value={modelId} onChange={setModelId} />
          </div>

          <Label className="mt-6 block">MRI image</Label>
          <label
            data-tour="up-file"
            onDragOver={(e) => { e.preventDefault(); if (!loading) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!loading) onFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`mt-2 block aspect-video rounded-lg border-2 border-dashed transition flex items-center justify-center text-center p-6 overflow-hidden ${dragging ? "border-primary bg-primary/10" : "border-border bg-muted/30"} ${loading ? "opacity-60 cursor-not-allowed" : "hover:bg-muted/50 cursor-pointer"}`}
          >
            {preview ? (
              <img src={preview} alt="MRI preview" className="max-h-full max-w-full object-contain" />
            ) : file ? (
              <div>
                <Brain className="h-8 w-8 text-primary mx-auto" />
                <div className="mt-3 text-sm font-medium">{file.name}</div>
                <div className="text-xs text-muted-foreground mt-1">Ready to analyze · click or drop to change</div>
              </div>
            ) : (
              <div>
                <UploadIcon className="h-8 w-8 text-muted-foreground mx-auto" />
                <div className="mt-3 text-sm font-medium">{dragging ? "Drop the MRI here" : "Click or drag an MRI here"}</div>
                <div className="text-xs text-muted-foreground mt-1">PNG, JPG or DICOM up to {MAX_UPLOAD_MB} MB</div>
              </div>
            )}
            <input
              type="file"
              accept="image/*,.dcm,.dicom"
              className="hidden"
              // locked while analyzing, so a result can never be attached to a different file
              disabled={loading}
              onChange={(e) => {
                onFile(e.target.files?.[0] ?? null);
                e.target.value = ""; // allow picking the same file again after Reset
              }}
            />
          </label>

          <div className="mt-4 space-y-1.5" data-tour="up-notes">
            <Label htmlFor="notes">Technician notes</Label>
            <Textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sequence, contrast, anything the doctor should know…" />
          </div>

          <div className="mt-6 flex gap-2" data-tour="up-run">
            <Button onClick={analyze} disabled={!file || loading || !modelId} className="flex-1">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing...</> : <><Sparkles className="h-4 w-4" /> {result ? "Re-run analysis" : "Run analysis"}</>}
            </Button>
            <Button variant="outline" onClick={reset} disabled={loading || (!file && !result)}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </div>
        </div>

        {/* RIGHT: results */}
        <div className="rounded-xl border border-border bg-card p-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <h2 className="font-semibold" data-tour="up-results">Analysis results</h2>

          {!result && !loading && (
            <div className="mt-10 flex flex-col items-center justify-center text-center py-16 text-muted-foreground">
              <Brain className="h-12 w-12 mb-3 opacity-30" />
              <p className="text-sm">Upload an MRI and run analysis to see results.</p>
            </div>
          )}

          {loading && (
            <div className="mt-10 flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="mt-4 text-sm">Running AI inference...</p>
            </div>
          )}

          {result && !loading && (
            <div className="mt-4 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Detected</div>
                  <div className="text-2xl font-bold tracking-tight">{result.tumor_type}</div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium border ${riskColor(result.risk)}`}>
                  {result.risk} risk
                </span>
              </div>

              <WarningBox warnings={result.warnings} uncertain={result.uncertain} />

              <HeatmapViewer
                heatmapSrc={result.heatmap_png}
                imageSrc={result.processed_png}
                label={result.model_name}
                showHeatmap={showHeatmap}
                onToggle={setShowHeatmap}
              />

              <div className="grid grid-cols-3 gap-3">
                <Stat icon={Sparkles} label="Confidence" value={`${result.confidence.toFixed(1)}%`} />
                <Stat icon={Ruler} label="Size (est.)" value={sizeLabel(result.tumor_type, result.size_mm)} />
                <Stat icon={ShieldAlert} label="Risk" value={result.risk} />
              </div>

              <div className="rounded-lg border border-border p-4 bg-muted/30">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-primary mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Position</div>
                    <div className="text-sm font-medium">{result.position.region}</div>
                    {hasPosition(result.tumor_type, result.position.x, result.position.y) && (
                      <div className="text-xs text-muted-foreground mt-0.5 font-mono">x: {result.position.x}% · y: {result.position.y}%</div>
                    )}
                    {result.size_note && <div className="text-xs text-muted-foreground mt-1.5">{result.size_note}</div>}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border p-4">
                <div className="text-xs text-muted-foreground mb-3">Class probabilities</div>
                <ProbabilityBars probabilities={result.probabilities} predicted={result.tumor_type} />
              </div>

              <div className="text-xs text-muted-foreground italic flex items-start gap-1.5">
                <Cpu className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                {result.model_name} · {result.inference_ms} ms. Position and size are rough estimates from the Grad-CAM heatmap and the image (the white outline, when shown, is the region measured); the risk tier is rule-based. Requires doctor review.
              </div>

              <Button data-tour="up-save" className="w-full" variant="outline" onClick={save} disabled={saveScan.isPending}>
                {saveScan.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : <><Save className="h-4 w-4" /> Save to patient record</>}
              </Button>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
