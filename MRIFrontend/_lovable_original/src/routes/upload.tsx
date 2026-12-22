import { createFileRoute } from "@tanstack/react-router";
import { Brain, Upload as UploadIcon, Loader2, Ruler, MapPin, ShieldAlert, Sparkles, RotateCcw } from "lucide-react";
import { useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { riskColor, type ScanResult } from "@/lib/mockScans";

export const Route = createFileRoute("/upload")({
  head: () => ({ meta: [{ title: "Upload & Analyze — NeuroScan" }] }),
  component: UploadPage,
});

function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [patientName, setPatientName] = useState("");
  const [patientId, setPatientId] = useState("");

  const onFile = (f: File | null) => {
    setFile(f);
    setResult(null);
    if (f) setPreview(URL.createObjectURL(f));
    else setPreview(null);
  };

  const analyze = async () => {
    if (!file) return;
    setLoading(true);
    // TODO: replace with real API call:
    //   const fd = new FormData(); fd.append("image", file);
    //   const res = await fetch("/api/analyze", { method: "POST", body: fd });
    //   const data = await res.json();
    await new Promise((r) => setTimeout(r, 1600));
    setResult({
      id: `SCN-${Math.floor(1000 + Math.random() * 9000)}`,
      patientName: patientName || "Unknown patient",
      patientId: patientId || "PT-XXXXX",
      date: new Date().toISOString().slice(0, 10),
      tumorType: "Glioma",
      confidence: 87,
      risk: "High",
      sizeMm: 24.6,
      position: { region: "Right frontal lobe", x: 62, y: 38 },
      notes: "Placeholder result — wire your API in src/routes/upload.tsx",
    });
    setLoading(false);
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
  };

  return (
    <AppLayout title="Upload & Analyze" subtitle="Upload an MRI scan and run AI inference">
      <div className="grid lg:grid-cols-2 gap-6">
        {/* LEFT: upload */}
        <div className="rounded-xl border border-border bg-card p-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <h2 className="font-semibold">Patient & scan</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pname">Patient name</Label>
              <Input id="pname" value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="John Doe" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pid">Patient ID</Label>
              <Input id="pid" value={patientId} onChange={(e) => setPatientId(e.target.value)} placeholder="PT-00001" />
            </div>
          </div>

          <Label className="mt-6 block">MRI image</Label>
          <label
            className="mt-2 block aspect-video rounded-lg border-2 border-dashed border-border bg-muted/30 hover:bg-muted/50 transition cursor-pointer flex items-center justify-center text-center p-6 overflow-hidden"
          >
            {preview ? (
              <img src={preview} alt="MRI preview" className="max-h-full max-w-full object-contain" />
            ) : (
              <div>
                <UploadIcon className="h-8 w-8 text-muted-foreground mx-auto" />
                <div className="mt-3 text-sm font-medium">Click to upload MRI</div>
                <div className="text-xs text-muted-foreground mt-1">PNG, JPG or DICOM up to 20MB</div>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <div className="mt-6 flex gap-2">
            <Button onClick={analyze} disabled={!file || loading} className="flex-1">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing...</> : <><Sparkles className="h-4 w-4" /> Run analysis</>}
            </Button>
            <Button variant="outline" onClick={reset} disabled={!file && !result}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </div>
        </div>

        {/* RIGHT: results */}
        <div className="rounded-xl border border-border bg-card p-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <h2 className="font-semibold">Analysis results</h2>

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

          {result && (
            <div className="mt-4 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Detected</div>
                  <div className="text-2xl font-bold tracking-tight">{result.tumorType}</div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium border ${riskColor(result.risk)}`}>
                  {result.risk} risk
                </span>
              </div>

              {/* Heatmap overlay */}
              <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900">
                {preview && <img src={preview} alt="scan" className="absolute inset-0 w-full h-full object-cover opacity-70" />}
                <div
                  className="absolute h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: `${result.position.x}%`,
                    top: `${result.position.y}%`,
                    background: "radial-gradient(circle, oklch(0.7 0.25 25/0.85) 0%, oklch(0.75 0.2 60/0.5) 40%, transparent 70%)",
                    mixBlendMode: "screen",
                  }}
                />
                <div className="absolute inset-0 ring-2 ring-inset ring-primary/20 rounded-lg" />
                <div className="absolute top-3 left-3 text-xs text-white/80 font-mono bg-black/40 px-2 py-1 rounded">
                  HEATMAP · {result.id}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Stat icon={Sparkles} label="Confidence" value={`${result.confidence}%`} />
                <Stat icon={Ruler} label="Size" value={`${result.sizeMm} mm`} />
                <Stat icon={ShieldAlert} label="Risk" value={result.risk} />
              </div>

              <div className="rounded-lg border border-border p-4 bg-muted/30">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-primary mt-0.5" />
                  <div>
                    <div className="text-xs text-muted-foreground">Position</div>
                    <div className="text-sm font-medium">{result.position.region}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 font-mono">x: {result.position.x}% · y: {result.position.y}%</div>
                  </div>
                </div>
              </div>

              {result.notes && (
                <div className="text-xs text-muted-foreground italic">{result.notes}</div>
              )}

              <Button className="w-full" variant="outline">Save to patient record</Button>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Brain; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3 bg-muted/20">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}
