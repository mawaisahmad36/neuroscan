import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft, CheckCircle2, Cpu, FileText, Loader2, MapPin, Printer, Ruler, ShieldAlert, Sparkles, Stethoscope, Trash2, UserRound, GitCompare, RotateCcw, Save,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { reportTour } from "@/lib/tours";
import { ModelSelect } from "@/components/ModelSelect";
import { HeatmapViewer, ProbabilityBars, Stat, WarningBox, hasPosition, sizeLabel } from "@/components/ScanVisuals";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { analyzeScan } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  downloadScanFile, formatDate, riskColor, statusColor, STATUS_LABELS, useDeleteScan, useScan, useSignedUrls, useUpdateScan,
} from "@/lib/scans";
import type { AnalysisResult, Scan } from "@/lib/types";
import { ROLE_LABELS } from "@/lib/types";

export const Route = createFileRoute("/scans/$scanId")({
  head: () => ({ meta: [{ title: "Scan report — NeuroScan" }] }),
  component: ScanPage,
});

const card = "rounded-xl border border-border bg-card p-6";
const shadow = { boxShadow: "var(--shadow-clinical)" };

function ScanPage() {
  const { scanId } = Route.useParams();
  const { role, isStaff } = useAuth();
  const navigate = useNavigate();
  const { data: scan, isLoading, error } = useScan(scanId);
  const { data: urls } = useSignedUrls([scan?.image_path, scan?.heatmap_path]);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const deleteScan = useDeleteScan();

  if (isLoading || error || !scan) {
    return (
      <AppLayout title="Scan report">
        {isLoading ? (
          <div className="py-24 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <div className="py-24 text-center">
            <p className="text-sm text-muted-foreground">{error ? error.message : "This scan doesn't exist or you don't have access to it."}</p>
            <Button asChild variant="outline" className="mt-6"><Link to="/history"><ArrowLeft className="h-4 w-4" /> Back</Link></Button>
          </div>
        )}
      </AppLayout>
    );
  }

  const remove = () =>
    deleteScan.mutate(scan, {
      onSuccess: () => {
        toast.success(`${scan.scan_code} deleted`);
        navigate({ to: "/history" });
      },
      onError: (err) => toast.error("Delete failed", { description: err.message }),
    });

  return (
    <AppLayout
      title={`Report ${scan.scan_code}`}
      subtitle={`${scan.patient?.full_name ?? ""} · ${formatDate(scan.created_at)}`}
      tour={reportTour(isStaff, role === "doctor")}
      actions={
        <div className="flex gap-2" data-tour="rep-actions">
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          {role === "doctor" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive"><Trash2 className="h-4 w-4" /> Delete</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {scan.scan_code}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently removes the scan, its images and the report. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      }
    >
      <Link to="/history" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 print:hidden">
        <ArrowLeft className="h-4 w-4" /> {isStaff ? "Scan history" : "My reports"}
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* LEFT: AI result */}
        <div className="lg:col-span-2 space-y-6">
          <div className={card} style={shadow}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">AI finding</div>
                <div className="text-2xl font-bold tracking-tight">{scan.tumor_type}</div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${riskColor(scan.risk)}`}>{scan.risk} risk</span>
            </div>

            {isStaff && scan.warnings && scan.warnings.length > 0 && (
              <div className="mt-4"><WarningBox warnings={scan.warnings} uncertain={scan.uncertain} /></div>
            )}

            <div className="mt-5" data-tour="rep-viewer">
              <HeatmapViewer
                heatmapSrc={scan.heatmap_path ? urls?.[scan.heatmap_path] : undefined}
                imageSrc={scan.image_path ? urls?.[scan.image_path] : undefined}
                label={scan.scan_code}
                showHeatmap={showHeatmap}
                onToggle={setShowHeatmap}
              />
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3" data-tour="rep-stats">
              <Stat icon={Sparkles} label="Confidence" value={`${Number(scan.confidence).toFixed(1)}%`} />
              <Stat icon={Ruler} label="Size (est.)" value={sizeLabel(scan.tumor_type, scan.size_mm)} />
              <Stat icon={ShieldAlert} label="Risk" value={scan.risk} />
            </div>

            <div className="mt-5 grid sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-border p-4 bg-muted/30">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-primary mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Position</div>
                    <div className="text-sm font-medium">{scan.position_region ?? "—"}</div>
                    {hasPosition(scan.tumor_type, scan.position_x, scan.position_y) && (
                      <div className="text-xs text-muted-foreground mt-0.5 font-mono">x: {scan.position_x}% · y: {scan.position_y}%</div>
                    )}
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-border p-4" data-tour="rep-probs">
                <div className="text-xs text-muted-foreground mb-3">Class probabilities</div>
                <ProbabilityBars probabilities={scan.probabilities} predicted={scan.tumor_type} />
              </div>
            </div>

            <p className="mt-4 text-xs text-muted-foreground italic flex items-start gap-1.5">
              <Cpu className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              {scan.model_name ?? scan.model_id}. Position and size are rough estimates from the Grad-CAM heatmap and the image
              (the white outline, when shown, is the region measured); the risk tier is rule-based.
              AI output supports, but does not replace, a doctor's diagnosis.
            </p>
          </div>

          {isStaff && scan.original_path && <CompareModels scan={scan} />}
        </div>

        {/* RIGHT: patient, scan info, review */}
        <div className="space-y-6">
          <div className={card} style={shadow}>
            <h3 className="font-semibold flex items-center gap-2"><UserRound className="h-4 w-4 text-primary" /> Patient</h3>
            <dl className="mt-4 space-y-2 text-sm">
              <Row label="Name" value={scan.patient?.full_name} />
              <Row label="Patient ID" value={scan.patient?.patient_code} mono />
              {scan.patient?.date_of_birth && <Row label="Date of birth" value={scan.patient.date_of_birth} />}
              {scan.patient?.gender && <Row label="Gender" value={scan.patient.gender} capitalize />}
              {isStaff && <Row label="Email" value={scan.patient?.email ?? "—"} />}
            </dl>
          </div>

          <div className={card} style={shadow}>
            <h3 className="font-semibold flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /> Scan</h3>
            <dl className="mt-4 space-y-2 text-sm">
              <Row label="Scan ID" value={scan.scan_code} mono />
              <Row label="Date" value={formatDate(scan.created_at)} />
              <Row label="Model" value={scan.model_name ?? scan.model_id} />
              {scan.uploader && <Row label="Uploaded by" value={`${scan.uploader.full_name} (${ROLE_LABELS[scan.uploader.role]})`} />}
              <div className="flex justify-between items-center">
                <dt className="text-muted-foreground">Status</dt>
                <dd><span className={`px-2 py-0.5 rounded-full text-xs border ${statusColor(scan.status)}`}>{STATUS_LABELS[scan.status]}</span></dd>
              </div>
            </dl>
            <TechnicianNotes scan={scan} editable={isStaff} />
          </div>

          <DoctorReview scan={scan} isDoctor={role === "doctor"} />
        </div>
      </div>
    </AppLayout>
  );
}

function Row({ label, value, mono, capitalize }: { label: string; value?: string | null; mono?: boolean; capitalize?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className={`text-right font-medium truncate ${mono ? "font-mono text-xs" : ""} ${capitalize ? "capitalize" : ""}`}>{value ?? "—"}</dd>
    </div>
  );
}

function TechnicianNotes({ scan, editable }: { scan: Scan; editable: boolean }) {
  const [notes, setNotes] = useState(scan.technician_notes ?? "");
  const update = useUpdateScan(scan.id);
  useEffect(() => setNotes(scan.technician_notes ?? ""), [scan.technician_notes]);

  if (!editable) {
    return scan.technician_notes ? (
      <div className="mt-4 pt-4 border-t border-border">
        <div className="text-xs text-muted-foreground">Technician notes</div>
        <p className="mt-1 text-sm whitespace-pre-wrap">{scan.technician_notes}</p>
      </div>
    ) : null;
  }

  const dirty = notes !== (scan.technician_notes ?? "");
  return (
    <div className="mt-4 pt-4 border-t border-border space-y-2">
      <Label htmlFor="tnotes" className="text-xs text-muted-foreground font-normal">Technician notes</Label>
      <Textarea id="tnotes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="No notes" />
      {dirty && (
        <Button
          size="sm"
          variant="outline"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({ technician_notes: notes.trim() || null }, {
              onSuccess: () => toast.success("Notes saved"),
              onError: (err) => toast.error("Could not save notes", { description: err.message }),
            })
          }
        >
          <Save className="h-3.5 w-3.5" /> Save notes
        </Button>
      )}
    </div>
  );
}

function DoctorReview({ scan, isDoctor }: { scan: Scan; isDoctor: boolean }) {
  const [diagnosis, setDiagnosis] = useState(scan.diagnosis ?? "");
  const [recommendations, setRecommendations] = useState(scan.recommendations ?? "");
  const update = useUpdateScan(scan.id);
  useEffect(() => {
    setDiagnosis(scan.diagnosis ?? "");
    setRecommendations(scan.recommendations ?? "");
  }, [scan.diagnosis, scan.recommendations]);

  const save = (status: Scan["status"], message: string) =>
    update.mutate(
      { diagnosis: diagnosis.trim() || null, recommendations: recommendations.trim() || null, status },
      { onSuccess: () => toast.success(message), onError: (err) => toast.error("Could not save review", { description: err.message }) },
    );

  const reviewed = scan.status === "reviewed";

  if (!isDoctor) {
    return (
      <div className={card} style={shadow} data-tour="rep-review">
        <h3 className="font-semibold flex items-center gap-2"><Stethoscope className="h-4 w-4 text-primary" /> Doctor's report</h3>
        {reviewed ? (
          <div className="mt-4 space-y-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Diagnosis</div>
              <p className="mt-1 whitespace-pre-wrap">{scan.diagnosis || "—"}</p>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Recommendations</div>
              <p className="mt-1 whitespace-pre-wrap">{scan.recommendations || "—"}</p>
            </div>
            <div className="pt-3 border-t border-border text-xs text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" />
              Reviewed by {scan.reviewer?.full_name ?? "a doctor"} on {formatDate(scan.reviewed_at)}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">Awaiting doctor review.</p>
        )}
      </div>
    );
  }

  return (
    <div className={card} style={shadow} data-tour="rep-review">
      <h3 className="font-semibold flex items-center gap-2"><Stethoscope className="h-4 w-4 text-primary" /> Doctor's review</h3>
      <div className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="diagnosis">Diagnosis</Label>
          <Textarea id="diagnosis" rows={4} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Findings and diagnosis…" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="recs">Recommendations</Label>
          <Textarea id="recs" rows={3} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} placeholder="Follow-up, further imaging, referral…" />
        </div>
        {reviewed && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
            Reviewed by {scan.reviewer?.full_name ?? "a doctor"} on {formatDate(scan.reviewed_at)} — visible to the patient.
          </p>
        )}
        <div className="flex flex-wrap gap-2 print:hidden">
          {reviewed ? (
            <>
              <Button size="sm" onClick={() => save("reviewed", "Report updated")} disabled={update.isPending}>
                <Save className="h-4 w-4" /> Update report
              </Button>
              <Button size="sm" variant="outline" onClick={() => save("pending_review", "Report reopened")} disabled={update.isPending}>
                <RotateCcw className="h-4 w-4" /> Reopen
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => save("reviewed", "Report finalized and shared with the patient")} disabled={update.isPending || !diagnosis.trim()}>
                <CheckCircle2 className="h-4 w-4" /> Finalize report
              </Button>
              <Button size="sm" variant="outline" onClick={() => save("pending_review", "Draft saved")} disabled={update.isPending}>
                <Save className="h-4 w-4" /> Save draft
              </Button>
            </>
          )}
        </div>
        {!reviewed && <p className="text-xs text-muted-foreground">The patient sees this report only after you finalize it.</p>}
      </div>
    </div>
  );
}

/** Re-run the stored original image through another model, side by side with the saved result. */
function CompareModels({ scan }: { scan: Scan }) {
  const [modelId, setModelId] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const blob = await downloadScanFile(scan.original_path!);
      setResult(await analyzeScan(blob, scan.original_path!.split("/").pop()!, modelId));
    } catch (err) {
      toast.error("Comparison failed", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  };

  const agrees = result && result.tumor_type === scan.tumor_type;

  return (
    <div className={`${card} print:hidden`} style={shadow} data-tour="rep-compare">
      <h3 className="font-semibold flex items-center gap-2"><GitCompare className="h-4 w-4 text-primary" /> Compare with another model</h3>
      <p className="mt-1 text-xs text-muted-foreground">Run this scan through a different model for a second opinion. The saved result is not changed.</p>
      <div className="mt-4 flex flex-col sm:flex-row gap-2 sm:items-start">
        <div className="flex-1"><ModelSelect value={modelId} onChange={setModelId} avoid={scan.model_id} /></div>
        <Button onClick={run} disabled={!modelId || loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Run
        </Button>
      </div>

      {result && (
        <div className="mt-5 grid sm:grid-cols-2 gap-4">
          <HeatmapViewer heatmapSrc={result.heatmap_png} imageSrc={result.processed_png} label={result.model_name} showHeatmap={showHeatmap} onToggle={setShowHeatmap} />
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">{result.model_name}</div>
                <div className="text-xl font-bold">{result.tumor_type}</div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-xs border ${agrees ? "bg-success/15 text-success border-success/30" : "bg-warning/15 text-warning-foreground border-warning/40"}`}>
                {agrees ? "Agrees" : "Disagrees"}
              </span>
            </div>
            <ProbabilityBars probabilities={result.probabilities} predicted={result.tumor_type} />
            <WarningBox warnings={result.warnings} uncertain={result.uncertain} />
            <div className="text-xs text-muted-foreground">
              Confidence {result.confidence.toFixed(1)}% · size {sizeLabel(result.tumor_type, result.size_mm)} · {result.inference_ms} ms
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
