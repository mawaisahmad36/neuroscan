import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TourStep } from "@/lib/tours";

/** First element with this data-tour value that is actually visible (desktop and mobile nav share names). */
function findTarget(name: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;
const CARD_W = 340;
const GAP = 14;
const MARGIN = 16;

/** Spotlight walkthrough: dims the page, highlights one element per step, with Next / Back / Skip. */
export function GuidedTour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  // steps whose element is not on this page (or not rendered yet, e.g. results before an analysis) are skipped
  const [available] = useState(() => steps.filter((s) => !s.target || findTarget(s.target)));
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(180);
  const cardRef = useRef<HTMLDivElement>(null);
  const step = available[index];
  const last = index === available.length - 1;

  const next = useCallback(() => (last ? onClose() : setIndex((i) => i + 1)), [last, onClose]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    if (!available.length) onClose();
  }, [available.length, onClose]);

  // bring the target into view, then follow it while the page scrolls or resizes
  useEffect(() => {
    if (!step) return;
    const el = step.target ? findTarget(step.target) : null;
    if (!el) {
      setBox(null);
      return;
    }
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
    let frame = 0;
    let prev = "";
    const track = () => {
      const r = el.getBoundingClientRect();
      const key = `${r.top}|${r.left}|${r.width}|${r.height}`;
      if (key !== prev) {
        prev = key;
        setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD });
      }
      frame = requestAnimationFrame(track);
    };
    track();
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [index, box?.width]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose]);

  if (!step) return null;

  // card placement: right of narrow targets on the left (sidebar), otherwise below, or above when there is no room
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_W, vw - 2 * MARGIN);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
  let pos: { top: number; left: number };
  if (!box) {
    pos = { top: (vh - cardH) / 2, left: (vw - width) / 2 };
  } else if (box.left + box.width < vw * 0.4 && box.left + box.width + GAP + width < vw - MARGIN) {
    pos = { top: box.top + box.height / 2 - cardH / 2, left: box.left + box.width + GAP };
  } else if (box.top + box.height + GAP + cardH < vh - MARGIN) {
    pos = { top: box.top + box.height + GAP, left: box.left };
  } else if (box.top - GAP - cardH > MARGIN) {
    pos = { top: box.top - GAP - cardH, left: box.left };
  } else {
    pos = { top: vh - cardH - MARGIN, left: box.left };
  }
  pos = { top: clamp(pos.top, MARGIN, vh - cardH - MARGIN), left: clamp(pos.left, MARGIN, vw - width - MARGIN) };

  return createPortal(
    <div className="fixed inset-0 z-[100] print:hidden" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* blocks clicks on the page while the tour is open */}
      <div className={cn("absolute inset-0", !box && "bg-slate-950/60")} onClick={(e) => e.stopPropagation()} />
      {box && (
        <div
          className="absolute rounded-lg ring-2 ring-primary pointer-events-none transition-all duration-300 ease-out"
          style={{ ...box, boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.6)" }}
        />
      )}
      <div
        ref={cardRef}
        className="absolute rounded-xl border border-border bg-card text-card-foreground p-5 shadow-2xl transition-all duration-300 ease-out"
        style={{ ...pos, width }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="text-xs font-medium text-primary">Step {index + 1} of {available.length}</div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground -mt-1 -mr-1 p-1" aria-label="Close tour">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 id="tour-title" className="mt-1 font-semibold">{step.title}</h2>
        <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{step.body}</p>

        <div className="mt-4 flex gap-1" aria-hidden>
          {available.map((_, i) => (
            <span key={i} className={cn("h-1 flex-1 rounded-full", i <= index ? "bg-primary" : "bg-muted")} />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} className="text-muted-foreground">
            {last ? "Close" : "Skip tour"}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={back} disabled={index === 0}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <Button size="sm" onClick={next} autoFocus>
              {last ? "Finish" : <>Next <ArrowRight className="h-4 w-4" /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
