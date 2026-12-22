import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowLeft, BadgeCheck, Brain, Database, Info, Layers, ScanSearch, ShieldCheck, Sparkles, Stethoscope, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { ABOUT_AI_TOUR } from "@/lib/tours";
import {
  AUGMENTATION, CLEANING, LIMITATIONS, MCNEMAR, MODELS, OUTPUTS, PREPROCESSING, RISK_RULES, SPLIT, SPLIT_ID, TRAINING,
} from "@/lib/modelInfo";

export const Route = createFileRoute("/about-ai")({
  head: () => ({ meta: [{ title: "About the AI — NeuroScan" }] }),
  component: AboutAiPage,
});

const card = "rounded-xl border border-border bg-card p-6";
const shadow = { boxShadow: "var(--shadow-clinical)" };
const ensemble = MODELS.find((m) => m.recommended)!;

const SUBTITLE = "How the models were built and tested, what each output means, and their limits";

/** Signed-in users see the page inside the app; visitors from the landing page see a public version. */
function AboutAiPage() {
  const { session, loading } = useAuth();
  if (!loading && !session) return <PublicAbout />;
  return (
    <AppLayout title="About the AI" subtitle={SUBTITLE} tour={ABOUT_AI_TOUR}>
      <AboutAiBody />
    </AppLayout>
  );
}

function PublicAbout() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-50">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <Brain className="h-5 w-5 text-primary" />
            </div>
            <span className="font-semibold text-lg tracking-tight">NeuroScan</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/login">Sign in</Link></Button>
            <Button asChild size="sm"><Link to="/signup">Get started</Link></Button>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-6 py-10">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>
        <h1 className="mt-4 text-3xl md:text-4xl font-bold tracking-tight">About the AI</h1>
        <p className="mt-2 mb-8 text-muted-foreground">{SUBTITLE}</p>
        <AboutAiBody />
      </main>
    </div>
  );
}

function AboutAiBody() {
  return (
      <div className="max-w-6xl space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-tour="ai-headline">
          <Headline icon={BadgeCheck} label="Test accuracy" value={`${ensemble.testAcc}%`} note={`95% CI ${ensemble.ci[0]}–${ensemble.ci[1]}%`} />
          <Headline icon={Activity} label="Macro ROC-AUC" value={ensemble.auc.toFixed(4)} note="1.0 = perfect ranking" />
          <Headline icon={ScanSearch} label="Tumor sensitivity" value={`${ensemble.tumorSensitivity}%`} note="tumors not called “no tumor”" />
          <Headline icon={Database} label="Test images" value="867" note="never seen in training" />
        </div>

        <div className="rounded-lg border border-warning/40 bg-warning/15 p-4 text-sm text-warning-foreground flex gap-3">
          <TriangleAlert className="h-5 w-5 shrink-0" />
          <p>
            NeuroScan is a research and teaching prototype, not a medical device. Its results come from one public dataset and
            must always be checked by a doctor.
          </p>
        </div>

        <Tabs defaultValue="overview">
          <div className="overflow-x-auto -mx-1 px-1" data-tour="ai-tabs">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="data">Data</TabsTrigger>
              <TabsTrigger value="training">Training</TabsTrigger>
              <TabsTrigger value="results">Results</TabsTrigger>
              <TabsTrigger value="outputs">Outputs</TabsTrigger>
              <TabsTrigger value="limits">Limitations</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="overview" className="mt-6 space-y-6"><Overview /></TabsContent>
          <TabsContent value="data" className="mt-6 space-y-6"><DataTab /></TabsContent>
          <TabsContent value="training" className="mt-6 space-y-6"><TrainingTab /></TabsContent>
          <TabsContent value="results" className="mt-6 space-y-6"><ResultsTab /></TabsContent>
          <TabsContent value="outputs" className="mt-6 space-y-6"><OutputsTab /></TabsContent>
          <TabsContent value="limits" className="mt-6 space-y-6"><LimitsTab /></TabsContent>
        </Tabs>
      </div>
  );
}

// ------------------------------------------------------------------ tabs
const PIPELINE = [
  { icon: ScanSearch, title: "Upload", text: "PNG, JPG or DICOM slice" },
  { icon: Layers, title: "Preprocess", text: "Crop brain, CLAHE, pad, resize" },
  { icon: Brain, title: "3 models + TTA", text: "Each also sees the flipped image" },
  { icon: Sparkles, title: "Calibrate & average", text: "Temperature scaling, equal weights" },
  { icon: Activity, title: "Explain", text: "Grad-CAM, size, position, risk, warnings" },
  { icon: Stethoscope, title: "Doctor review", text: "Diagnosis, then finalize" },
];

function Overview() {
  return (
    <>
      <Section title="What the AI does">
        <p>
          It classifies one brain MRI slice into <b>glioma</b>, <b>meningioma</b>, <b>pituitary tumor</b> or <b>no tumor</b>,
          and shows a heatmap of where it looked. Three deep-learning models, pretrained on ImageNet and fine-tuned on MRI
          scans, vote together as an ensemble.
        </p>
        <ol className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PIPELINE.map((s, i) => (
            <li key={s.title} className="rounded-lg border border-border p-4 bg-muted/20 flex gap-3">
              <div className="h-8 w-8 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold">{i + 1}</div>
              <div>
                <div className="font-medium flex items-center gap-1.5"><s.icon className="h-4 w-4 text-primary" /> {s.title}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.text}</div>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="System parts">
        <Table
          head={["Part", "Technology", "Job"]}
          rows={[
            ["Training", "Google Colab (Tesla T4), TensorFlow / Keras, scikit-learn, OpenCV", "Clean data, train, fine-tune, calibrate, evaluate, build the ensemble"],
            ["AI server", "Python, FastAPI, TensorFlow (CPU), OpenCV, pydicom", "Preprocess uploads, predict, heatmap, size, position, risk, warnings"],
            ["Web app", "React, TypeScript, TanStack, Tailwind, Supabase", "Technician, doctor and patient workflow; patient records and images"],
          ]}
        />
      </Section>
    </>
  );
}

function DataTab() {
  const total = (k: "raw" | "clean" | "train" | "val" | "test") => SPLIT.reduce((s, r) => s + r[k], 0);
  return (
    <>
      <Section title="Dataset">
        <p>
          Brain Tumor MRI Dataset (Masoud Nickparvar, Kaggle), which combines the Figshare, SARTAJ and Br35H collections
          of 2D MRI slices. After cleaning, {total("clean").toLocaleString()} of {total("raw").toLocaleString()} images remain.
        </p>
        <Table
          className="mt-4"
          head={["Class", "Raw", "After cleaning", "Train", "Validation", "Test"]}
          rows={[
            ...SPLIT.map((r) => [r.cls, r.raw, r.clean, r.train, r.val, r.test].map(String)),
            ["Total", ...(["raw", "clean", "train", "val", "test"] as const).map((k) => total(k).toLocaleString())],
          ]}
          boldLast
        />
      </Section>
      <Section title="Cleaning: preventing data leakage">
        <p>Public MRI sets repeat the same slice, sometimes in both the train and test folders, which inflates accuracy. So:</p>
        <Steps items={CLEANING} />
        <p className="mt-3 text-xs text-muted-foreground">
          The split is saved once and every model is tested on exactly the same images (split ID <code className="font-mono">{SPLIT_ID}</code>).
        </p>
      </Section>
    </>
  );
}

function TrainingTab() {
  return (
    <>
      <Section title="Preprocessing (same in training and in the app)">
        <ol className="space-y-2">
          {PREPROCESSING.map((p, i) => (
            <li key={p.step} className="flex gap-3">
              <span className="h-6 w-6 shrink-0 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center">{i + 1}</span>
              <span><b className="font-medium">{p.step}.</b> <span className="text-muted-foreground">{p.detail}</span></span>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Data augmentation (training only)">
        <Table head={["Transform", "EfficientNetB0", "ConvNeXt-Tiny, EfficientNetV2-S"]} rows={AUGMENTATION.map((a) => [a.name, a.b0, a.ft])} />
      </Section>
      <Section title="Two-stage training and fine-tuning">
        <p>
          Stage 1 trains only the new classifier head with the pretrained backbone frozen. Stage 2 unfreezes the whole
          network and fine-tunes it at a low learning rate, keeping the checkpoint with the lowest validation loss.
        </p>
        <Table className="mt-4" head={["Setting", "EfficientNetB0", "ConvNeXt-Tiny, EfficientNetV2-S"]} rows={TRAINING.map((t) => [t.name, t.b0, t.ft])} />
      </Section>
      <Section title="After training">
        <ul className="list-disc pl-5 space-y-1.5">
          <li><b className="font-medium">Test-time augmentation:</b> each prediction averages the image and its horizontal flip.</li>
          <li><b className="font-medium">Temperature scaling:</b> one temperature per model, fitted on the validation set, so “90% confident” means right about 90% of the time. It never changes the predicted class.</li>
          <li><b className="font-medium">Ensemble:</b> equal weights were chosen on the validation set (a greedy search gave the same result); the ensemble is calibrated once more.</li>
        </ul>
      </Section>
    </>
  );
}

function ResultsTab() {
  const lo = 96.5, hi = 100;
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <>
      <Section title="Accuracy on the shared test set (867 images)">
        <p className="text-muted-foreground">Dot = test accuracy, line = 95% bootstrap confidence interval. The intervals overlap, so the top models are statistically close.</p>
        <div className="mt-5 space-y-4">
          {MODELS.map((m) => (
            <div key={m.name} className="grid grid-cols-[9rem_1fr_3.5rem] sm:grid-cols-[12rem_1fr_4rem] items-center gap-3">
              <div className={cn("text-sm truncate", m.recommended && "font-semibold")}>{m.name}</div>
              <div className="relative h-6">
                <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
                <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary/30" style={{ left: x(m.ci[0]), width: `calc(${x(m.ci[1])} - ${x(m.ci[0])})` }} />
                <div
                  className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full", m.recommended ? "bg-primary" : "bg-muted-foreground")}
                  style={{ left: x(m.testAcc) }}
                  title={`${m.testAcc}% (95% CI ${m.ci[0]}–${m.ci[1]}%)`}
                />
              </div>
              <div className="text-sm font-mono text-right">{m.testAcc}%</div>
            </div>
          ))}
          <div className="grid grid-cols-[9rem_1fr_3.5rem] sm:grid-cols-[12rem_1fr_4rem] gap-3 text-[11px] text-muted-foreground">
            <span />
            <div className="relative h-4">
              {[97, 98, 99, 100].map((t) => (
                <span key={t} className="absolute -translate-x-1/2" style={{ left: x(t) }}>{t}%</span>
              ))}
            </div>
            <span />
          </div>
        </div>
      </Section>

      <Section title="All metrics">
        <Table
          head={["Model", "Val acc", "Test acc", "95% CI", "Macro F1", "ROC-AUC", "Tumor sens.", "ECE", "Errors"]}
          rows={MODELS.map((m) => [
            m.name, `${m.valAcc}%`, `${m.testAcc}%`, `${m.ci[0]}–${m.ci[1]}%`, `${m.macroF1}%`, m.auc.toFixed(4),
            `${m.tumorSensitivity}%`, m.ece.toFixed(4), `${m.errors} / 867`,
          ])}
          boldFirst
        />
        <dl className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-muted-foreground">
          <Def term="Macro F1">Mean of the per-class F1 scores, so the smaller “no tumor” class counts equally.</Def>
          <Def term="ROC-AUC">How well the model ranks the right class above the others, averaged over classes (1.0 is perfect).</Def>
          <Def term="Tumor sensitivity">Share of tumor scans not called “no tumor”: missing a tumor is the costliest error.</Def>
          <Def term="ECE">Calibration error: gap between confidence and actual accuracy. Lower is better.</Def>
        </dl>
      </Section>

      <Section title="Each model">
        <div className="grid md:grid-cols-2 gap-4">
          {MODELS.map((m) => (
            <div key={m.name} className={cn("rounded-lg border p-4", m.recommended ? "border-primary/40 bg-primary/5" : "border-border")}>
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold">{m.name}</div>
                {m.recommended && <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary text-primary-foreground">Recommended</span>}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">{m.family}</div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <Pair k="Input size" v={`${m.input} px`} />
                <Pair k="Parameters" v={m.params} />
                <Pair k="Temperature" v={m.temperature.toFixed(3)} />
                <Pair k="Grad-CAM layer" v={m.gradcamLayer} mono />
                <Pair k="Test accuracy" v={`${m.testAcc}%`} />
                <Pair k="ROC-AUC" v={m.auc.toFixed(4)} />
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">{m.note}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Are the differences real? (McNemar's test against ConvNeXt-Tiny)">
        <Table
          head={["Compared with", "Only ConvNeXt right", "Only this model right", "p-value"]}
          rows={MCNEMAR.map((r) => [r.vs, String(r.onlyRef), String(r.onlyThis), r.p.toFixed(3)])}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          Only the gap to EfficientNetB0 is significant (p &lt; 0.05). ConvNeXt-Tiny, EfficientNetV2-S and the ensemble cannot be
          told apart on this test set. Older DenseNet121 and first-run EfficientNetB0 models were trained on a different split and are excluded.
        </p>
      </Section>
    </>
  );
}

const JET = "linear-gradient(to right, #00007f, #0000ff, #00ffff, #7fff7f, #ffff00, #ff0000, #7f0000)";

function OutputsTab() {
  return (
    <>
      <Section title="What each output means">
        <p>Only the class and probabilities come from the neural networks; everything else is derived by rules.</p>
        <Table className="mt-4" head={["Output", "How it is produced", "How far to trust it"]} rows={OUTPUTS.map((o) => [o.name, o.how, o.trust])} boldFirst />
      </Section>
      <div className="grid lg:grid-cols-2 gap-6">
        <Section title="Reading the heatmap">
          <div className="flex items-center gap-2 text-xs">
            <span>Low</span>
            <span className="h-2 w-40 rounded-full" style={{ background: JET }} />
            <span>High attention</span>
          </div>
          <ul className="mt-4 list-disc pl-5 space-y-1.5">
            <li>Weak attention and everything outside the head are left transparent.</li>
            <li>The <b className="font-medium">white outline</b> is the region that was measured for size.</li>
            <li>No outline means the size could not be estimated reliably; the report says “Not estimated”.</li>
            <li>Click the heatmap to enlarge it, or switch to Original to see the plain scan.</li>
          </ul>
        </Section>
        <Section title="Risk tier rule">
          <Table head={["Tumor type", "Risk tier"]} rows={RISK_RULES.map((r) => [r.type, r.rule])} />
          <p className="mt-3 text-xs text-muted-foreground">A triage hint for the app, not a clinical or WHO grade.</p>
        </Section>
      </div>
      <Section title="Warnings and the “Uncertain” badge">
        <ul className="list-disc pl-5 space-y-1.5">
          <li><b className="font-medium">Low confidence:</b> below 70%; the warning names the second most likely class.</li>
          <li><b className="font-medium">Models disagree:</b> the ensemble's three models voted for different classes; each vote is listed.</li>
          <li><b className="font-medium">No brain outline:</b> the image could not be cropped to a brain, so it may not be a usable MRI.</li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Flagged scans show an “Uncertain” or “Check” badge to staff in the history and dashboard.</p>
      </Section>
    </>
  );
}

function LimitsTab() {
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {LIMITATIONS.map((g) => (
        <Section key={g.group} title={g.group}>
          <ul className="space-y-2">
            {g.items.map((t) => (
              <li key={t} className="flex gap-2"><Info className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" /><span>{t}</span></li>
            ))}
          </ul>
        </Section>
      ))}
      <div className="lg:col-span-3 rounded-lg border border-border p-4 text-sm flex gap-3 bg-muted/20">
        <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
        <p className="text-muted-foreground">
          Planned improvements: tumor segmentation for real size measurements, validation on outside data, patient-level splits,
          out-of-distribution detection, and 3D multi-sequence input.
        </p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ small pieces
function Headline({ icon: Icon, label, value, note }: { icon: typeof Brain; label: string; value: string; note: string }) {
  return (
    <div className="p-5 rounded-xl border border-border bg-card" style={shadow}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight">{value}</div>
      <div className="text-xs text-muted-foreground mt-0.5">{note}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card} style={shadow}>
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-3 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="mt-3 space-y-2">
      {items.map((t, i) => (
        <li key={t} className="flex gap-3">
          <span className="h-6 w-6 shrink-0 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center">{i + 1}</span>
          <span className="text-muted-foreground">{t}</span>
        </li>
      ))}
    </ol>
  );
}

function Table({ head, rows, className, boldFirst, boldLast }: {
  head: string[]; rows: string[][]; className?: string; boldFirst?: boolean; boldLast?: boolean;
}) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border border-border", className)}>
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="text-left font-medium px-3 py-2 whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={cn("border-t border-border", boldLast && i === rows.length - 1 && "font-semibold bg-muted/20")}>
              {r.map((c, j) => <td key={j} className={cn("px-3 py-2 align-top", boldFirst && j === 0 && "font-medium whitespace-nowrap")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Def({ term, children }: { term: string; children: ReactNode }) {
  return <div><dt className="inline font-medium text-foreground">{term}: </dt><dd className="inline">{children}</dd></div>;
}

function Pair({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={cn("text-right truncate", mono && "font-mono text-[11px]")}>{v}</dd>
    </>
  );
}
