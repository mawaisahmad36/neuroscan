import { Brain, Maximize2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Small "AI uncertain" chip for lists (staff only). */
export function UncertainBadge({ scan }: { scan: { uncertain?: boolean | null; warnings?: string[] | null } }) {
  if (!scan.uncertain && !scan.warnings?.length) return null;
  return (
    <span
      title={scan.warnings?.join("\n") || "Uncertain AI result"}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border bg-warning/15 text-warning-foreground border-warning/40"
    >
      <TriangleAlert className="h-3 w-3" /> {scan.uncertain ? "Uncertain" : "Check"}
    </span>
  );
}

/** Size for display: the API sends 0 both for "no tumor" and for "could not be estimated reliably". */
export function sizeLabel(tumorType: string, sizeMm: number | string | null | undefined) {
  const size = Number(sizeMm);
  if (size > 0) return `${size} mm`;
  return tumorType === "No tumor" ? "—" : "Not estimated";
}

/** Position coordinates are meaningless for "No tumor" and missing for older scans. */
export function hasPosition(tumorType: string, x: number | null | undefined, y: number | null | undefined) {
  return tumorType !== "No tumor" && x != null && y != null;
}

/** AI uncertainty warnings (low confidence, ensemble disagreement, no brain outline). */
export function WarningBox({ warnings, uncertain }: { warnings?: string[] | null; uncertain?: boolean | null }) {
  if (!warnings?.length) return null;
  return (
    <div className="rounded-lg border border-warning/40 bg-warning/15 p-3 text-xs text-warning-foreground flex items-start gap-2">
      <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <div className="font-medium">{uncertain ? "Uncertain result: needs careful review" : "Check this result"}</div>
        {warnings.map((w) => <div key={w}>{w}</div>)}
      </div>
    </div>
  );
}

export function Stat({ icon: Icon, label, value }: { icon: typeof Brain; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3 bg-muted/20">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}

/** Horizontal bars for the per-class probabilities (values 0-100). */
export function ProbabilityBars({ probabilities, predicted }: { probabilities: Record<string, number>; predicted: string }) {
  const entries = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-2">
      {entries.map(([label, p]) => (
        <div key={label}>
          <div className="flex justify-between text-xs">
            <span className={cn(label === predicted ? "font-medium text-foreground" : "text-muted-foreground")}>{label}</span>
            <span className="font-mono text-muted-foreground">{Number(p).toFixed(1)}%</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={cn("h-full rounded-full", label === predicted ? "bg-primary" : "bg-muted-foreground/30")}
              style={{ width: `${Math.max(0.5, Number(p))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Same colors as the backend's overlay (OpenCV COLORMAP_JET); weak attention is left transparent. */
const JET = "linear-gradient(to right, #00007f, #0000ff, #00ffff, #7fff7f, #ffff00, #ff0000, #7f0000)";

function HeatmapLegend() {
  return (
    <div className="flex items-center gap-2 text-[10px] text-white/80">
      <span>Low</span>
      <span className="h-1.5 w-24 rounded-full" style={{ background: JET }} />
      <span>High</span>
      <span className="hidden sm:inline text-white/60">model attention · white outline = measured region</span>
    </div>
  );
}

function ViewToggle({ showHeatmap, onToggle }: { showHeatmap: boolean; onToggle: (heatmap: boolean) => void }) {
  return (
    <div className="flex rounded-md bg-black/50 p-0.5 text-xs print:hidden">
      {[true, false].map((h) => (
        <button
          key={String(h)}
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggle(h); }}
          className={cn("px-2 py-1 rounded", showHeatmap === h ? "bg-white/90 text-slate-900" : "text-white/80 hover:text-white")}
        >
          {h ? "Heatmap" : "Original"}
        </button>
      ))}
    </div>
  );
}

/** MRI viewer that toggles between the Grad-CAM heatmap and the preprocessed scan; click to enlarge. */
export function HeatmapViewer({ heatmapSrc, imageSrc, label, showHeatmap, onToggle }: {
  heatmapSrc?: string;
  imageSrc?: string;
  label: string;
  showHeatmap: boolean;
  onToggle: (heatmap: boolean) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const src = showHeatmap ? heatmapSrc : imageSrc;
  const alt = showHeatmap ? "Grad-CAM heatmap" : "MRI scan";
  return (
    <>
      <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900">
        {src ? (
          <button type="button" onClick={() => setZoomed(true)} className="absolute inset-0 cursor-zoom-in" title="Click to enlarge">
            <img src={src} alt={alt} className="w-full h-full object-contain" />
          </button>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Brain className="h-16 w-16 text-primary/30" strokeWidth={1} />
          </div>
        )}
        <div className="absolute inset-0 ring-2 ring-inset ring-primary/20 rounded-lg pointer-events-none" />
        <div className="absolute top-3 left-3 text-xs text-white/80 font-mono bg-black/40 px-2 py-1 rounded pointer-events-none">
          {showHeatmap ? "HEATMAP" : "MRI"} · {label}
        </div>
        <div className="absolute top-3 right-3"><ViewToggle showHeatmap={showHeatmap} onToggle={onToggle} /></div>
        {src && (
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2 pointer-events-none">
            {showHeatmap ? <div className="bg-black/40 px-2 py-1 rounded"><HeatmapLegend /></div> : <span />}
            <Maximize2 className="h-4 w-4 text-white/60 print:hidden" />
          </div>
        )}
      </div>

      <Dialog open={zoomed} onOpenChange={setZoomed}>
        <DialogContent className="max-w-4xl bg-slate-950 border-slate-800 p-3 sm:p-4">
          <DialogTitle className="sr-only">{alt} · {label}</DialogTitle>
          <div className="flex items-center justify-between gap-3 pr-8">
            <span className="text-xs text-white/80 font-mono">{label}</span>
            <ViewToggle showHeatmap={showHeatmap} onToggle={onToggle} />
          </div>
          {src && <img src={src} alt={alt} className="w-full max-h-[78vh] object-contain rounded" />}
          {showHeatmap && <HeatmapLegend />}
        </DialogContent>
      </Dialog>
    </>
  );
}
