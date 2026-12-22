import { createFileRoute } from "@tanstack/react-router";
import { Search, Filter, Download } from "lucide-react";
import { useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mockScans, riskColor } from "@/lib/mockScans";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Scan History — NeuroScan" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const [q, setQ] = useState("");
  const filtered = mockScans.filter(
    (s) =>
      s.patientName.toLowerCase().includes(q.toLowerCase()) ||
      s.patientId.toLowerCase().includes(q.toLowerCase()) ||
      s.id.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <AppLayout title="Scan history" subtitle="All MRI analyses saved to your account">
      <div className="flex flex-wrap gap-3 items-center justify-between mb-6">
        <div className="relative w-full max-w-md">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by patient, ID or scan #" className="pl-9" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Filter className="h-4 w-4" /> Filter</Button>
          <Button variant="outline" size="sm"><Download className="h-4 w-4" /> Export</Button>
        </div>
      </div>

      <div className="grid gap-3">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition"
            style={{ boxShadow: "var(--shadow-clinical)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-lg bg-gradient-to-br from-slate-800 to-slate-600 flex items-center justify-center text-white text-xs font-mono">
                  MRI
                </div>
                <div>
                  <div className="font-semibold">{s.patientName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{s.patientId} · {s.id} · {s.date}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <Field label="Type" value={s.tumorType} />
                <Field label="Confidence" value={`${s.confidence}%`} />
                <Field label="Size" value={s.sizeMm ? `${s.sizeMm} mm` : "—"} />
                <Field label="Position" value={s.position.region} />
                <span className={`px-2 py-1 rounded-full text-xs border ${riskColor(s.risk)}`}>{s.risk}</span>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="text-center py-16 text-sm text-muted-foreground">No scans match your search.</div>
        )}
      </div>
    </AppLayout>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
