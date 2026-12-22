import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowRight, BadgeCheck, Brain, Database, Layers, ScanSearch, ShieldCheck, Upload, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { MODELS } from "@/lib/modelInfo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NeuroScan — AI Brain Tumor Detection from MRI" },
      { name: "description", content: "Upload MRI scans and get instant AI-powered tumor classification, risk scoring, heatmap localization and size analysis." },
      { property: "og:title", content: "NeuroScan — AI Brain Tumor Detection" },
      { property: "og:description", content: "Instant AI-powered tumor classification and localization from MRI scans." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-50">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <Brain className="h-5 w-5 text-primary" />
            </div>
            <span className="font-semibold text-lg tracking-tight">NeuroScan</span>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition">Features</a>
            <a href="#how" className="hover:text-foreground transition">How it works</a>
            <a href="#ai" className="hover:text-foreground transition">The AI</a>
            <Link to="/about-ai" className="hover:text-foreground transition">About the AI</Link>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Button asChild size="sm">
                <Link to="/dashboard">Open dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/signup">Get started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section
        className="relative overflow-hidden"
        style={{ background: "var(--gradient-subtle)" }}
      >
        <div className="container mx-auto px-6 py-24 md:py-32 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-6">
              <Zap className="h-3.5 w-3.5" /> AI-powered diagnostics
            </div>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground leading-[1.05]">
              Brain tumor detection,<br />
              <span className="text-primary">in seconds.</span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-lg">
              Upload an MRI scan and receive instant classification, risk
              scoring, tumor localization heatmaps and size measurements —
              all in one clinical-grade workspace.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/upload"><Upload className="h-4 w-4" /> Analyze a scan</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/dashboard">View dashboard</Link>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div
              className="aspect-square rounded-2xl border border-border bg-card p-8 flex items-center justify-center"
              style={{ boxShadow: "var(--shadow-elevated)" }}
            >
              <div className="relative w-full h-full rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 overflow-hidden flex items-center justify-center">
                <Brain className="h-40 w-40 text-primary/40" strokeWidth={1} />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_40%,oklch(0.7_0.2_25/0.5),transparent_40%)]" />
                <div className="absolute top-4 left-4 text-xs text-white/80 font-mono">MRI_001.dcm</div>
                <div className="absolute bottom-4 right-4 px-2 py-1 rounded bg-destructive/90 text-destructive-foreground text-xs font-mono">
                  GLIOMA · 87%
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24">
        <div className="container mx-auto px-6">
          <div className="max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">A complete diagnostic workspace</h2>
            <p className="mt-4 text-muted-foreground">Every result you need from a single MRI upload.</p>
          </div>
          <div className="mt-12 grid md:grid-cols-3 gap-6">
            {[
              { icon: Brain, title: "Tumor classification", desc: "Identifies glioma, meningioma, pituitary or no tumor with confidence scoring." },
              { icon: Activity, title: "Risk + size analysis", desc: "Automatic risk tier, size in mm and anatomical position from each scan." },
              { icon: ShieldCheck, title: "Secure patient records", desc: "Per-user accounts with full history of past scans, ready for review." },
            ].map((f) => (
              <div
                key={f.title}
                className="p-6 rounded-xl border border-border bg-card"
                style={{ boxShadow: "var(--shadow-clinical)" }}
              >
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How */}
      <section id="how" className="py-24 bg-secondary/40 border-y border-border">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">How it works</h2>
          <div className="mt-12 grid md:grid-cols-3 gap-8">
            {[
              { n: "01", t: "Upload MRI", d: "Drag a DICOM or image file into the analyzer." },
              { n: "02", t: "AI inference", d: "The model returns type, risk, heatmap, position and size." },
              { n: "03", t: "Review & save", d: "Results are stored in patient history for later review." },
            ].map((s) => (
              <div key={s.n}>
                <div className="text-primary font-mono text-sm">{s.n}</div>
                <h3 className="mt-2 text-xl font-semibold">{s.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <AiSection />

      <footer id="about" className="py-10 border-t border-border">
        <div className="container mx-auto px-6 text-sm text-muted-foreground flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <span>© 2026 NeuroScan · Final Year Project</span>
            <Link to="/about-ai" className="hover:text-foreground transition">About the AI</Link>
          </div>
          <div className="text-xs">For research and educational use only. Not a medical device.</div>
        </div>
      </footer>
    </div>
  );
}

/** Landing-page summary of the models, linking to the full About the AI page. */
function AiSection() {
  const ensemble = MODELS.find((m) => m.recommended)!;
  const stats = [
    { icon: BadgeCheck, label: "Test accuracy", value: `${ensemble.testAcc}%` },
    { icon: Activity, label: "Macro ROC-AUC", value: ensemble.auc.toFixed(4) },
    { icon: ScanSearch, label: "Tumor sensitivity", value: `${ensemble.tumorSensitivity}%` },
    { icon: Database, label: "Held-out test images", value: "867" },
  ];
  return (
    <section id="ai" className="py-24">
      <div className="container mx-auto px-6">
        <div className="grid lg:grid-cols-2 gap-12 items-start">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-4">
              <Layers className="h-3.5 w-3.5" /> The AI behind NeuroScan
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">An ensemble of three deep-learning models</h2>
            <p className="mt-4 text-muted-foreground">
              ConvNeXt-Tiny, EfficientNetV2-S and EfficientNetB0, pretrained on ImageNet and fine-tuned on 6,101 cleaned brain
              MRI slices, vote together. Duplicate images were removed before splitting, and every model was tested on the same
              867 images it never saw in training.
            </p>
            <Button asChild className="mt-6">
              <Link to="/about-ai">How the AI works <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
          <div>
            <div className="grid grid-cols-2 gap-4">
              {stats.map((s) => (
                <div key={s.label} className="p-5 rounded-xl border border-border bg-card" style={{ boxShadow: "var(--shadow-clinical)" }}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{s.label}</span>
                    <s.icon className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-2 text-2xl font-bold tracking-tight">{s.value}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-border bg-card overflow-hidden" style={{ boxShadow: "var(--shadow-clinical)" }}>
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Model</th>
                    <th className="text-right font-medium px-4 py-2">Accuracy</th>
                    <th className="text-right font-medium px-4 py-2">AUC</th>
                  </tr>
                </thead>
                <tbody>
                  {MODELS.map((m) => (
                    <tr key={m.name} className={`border-t border-border ${m.recommended ? "font-semibold" : ""}`}>
                      <td className="px-4 py-2">{m.name}</td>
                      <td className="px-4 py-2 text-right font-mono">{m.testAcc}%</td>
                      <td className="px-4 py-2 text-right font-mono">{m.auc.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Results on one public dataset; real clinical performance will be lower. Every result needs a doctor's review.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
