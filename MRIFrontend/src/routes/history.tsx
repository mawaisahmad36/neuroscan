import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, Filter, Download, Loader2, ChevronRight } from "lucide-react";
import { useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { historyTour } from "@/lib/tours";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UncertainBadge, sizeLabel } from "@/components/ScanVisuals";
import { useAuth } from "@/lib/auth";
import type { ScanStatus } from "@/lib/types";
import { exportScansCsv, formatDate, riskColor, statusColor, STATUS_LABELS, useScans } from "@/lib/scans";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Scan History — NeuroScan" }] }),
  // ?q= (from Patients) and ?status= (from the Dashboard cards) pre-fill the search and filter
  validateSearch: (search: Record<string, unknown>): { q?: string; status?: ScanStatus } => ({
    ...(typeof search.q === "string" && search.q ? { q: search.q } : {}),
    ...(search.status === "pending_review" || search.status === "reviewed" ? { status: search.status } : {}),
  }),
  component: HistoryPage,
});

const ALL = "all";

function HistoryPage() {
  const { isStaff } = useAuth();
  const search = Route.useSearch();
  const [q, setQ] = useState(search.q ?? "");
  const [type, setType] = useState(ALL);
  const [risk, setRisk] = useState(ALL);
  const [status, setStatus] = useState<string>(search.status ?? ALL);
  const { data: scans = [], isLoading, error } = useScans();

  const needle = q.toLowerCase();
  const filtered = scans.filter(
    (s) =>
      (s.patient?.full_name.toLowerCase().includes(needle) ||
        s.patient?.patient_code.toLowerCase().includes(needle) ||
        s.scan_code.toLowerCase().includes(needle) ||
        s.tumor_type.toLowerCase().includes(needle)) &&
      (type === ALL || s.tumor_type === type) &&
      (risk === ALL || s.risk === risk) &&
      (status === ALL || s.status === status)
  );
  const activeFilters = [type, risk, status].filter((f) => f !== ALL).length;

  return (
    <AppLayout
      title={isStaff ? "Scan history" : "My reports"}
      subtitle={isStaff ? "All MRI analyses saved to your workspace" : "Your MRI reports reviewed by a doctor"}
      tour={historyTour(isStaff)}
    >
      <div className="flex flex-wrap gap-3 items-center justify-between mb-6">
        <div className="relative w-full max-w-md" data-tour="hist-search">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={isStaff ? "Search by patient, ID or scan #" : "Search by scan # or type"} className="pl-9" />
        </div>
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" data-tour="hist-filter">
                <Filter className="h-4 w-4" /> Filter{activeFilters ? ` (${activeFilters})` : ""}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Tumor type</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={type} onValueChange={setType}>
                {[ALL, "Glioma", "Meningioma", "Pituitary", "No tumor"].map((v) => (
                  <DropdownMenuRadioItem key={v} value={v}>{v === ALL ? "All types" : v}</DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Risk</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={risk} onValueChange={setRisk}>
                {[ALL, "Low", "Moderate", "High", "Critical"].map((v) => (
                  <DropdownMenuRadioItem key={v} value={v}>{v === ALL ? "All risk levels" : v}</DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              {isStaff && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Status</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={status} onValueChange={setStatus}>
                    <DropdownMenuRadioItem value={ALL}>All</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="pending_review">Pending review</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="reviewed">Reviewed</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button data-tour="hist-export" variant="outline" size="sm" onClick={() => exportScansCsv(filtered)} disabled={!filtered.length}>
            <Download className="h-4 w-4" /> Export
          </Button>
        </div>
      </div>

      <div className="grid gap-3" data-tour="hist-list">
        {filtered.map((s) => (
          <Link
            key={s.id}
            to="/scans/$scanId"
            params={{ scanId: s.id }}
            className="block rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition"
            style={{ boxShadow: "var(--shadow-clinical)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-lg bg-gradient-to-br from-slate-800 to-slate-600 flex items-center justify-center text-white text-xs font-mono">
                  MRI
                </div>
                <div>
                  <div className="font-semibold">{isStaff ? s.patient?.full_name : s.scan_code}</div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {isStaff ? `${s.patient?.patient_code} · ${s.scan_code} · ` : ""}{formatDate(s.created_at)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <Field label="Type" value={s.tumor_type} />
                <Field label="Confidence" value={`${Math.round(Number(s.confidence))}%`} />
                <Field label="Size" value={sizeLabel(s.tumor_type, s.size_mm)} />
                <Field label="Position" value={s.position_region ?? "—"} />
                {isStaff && <UncertainBadge scan={s} />}
                <span className={`px-2 py-1 rounded-full text-xs border ${riskColor(s.risk)}`}>{s.risk}</span>
                {isStaff && <span className={`px-2 py-1 rounded-full text-xs border ${statusColor(s.status)}`}>{STATUS_LABELS[s.status]}</span>}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          </Link>
        ))}
        {isLoading && <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
        {error && <div className="text-center py-16 text-sm text-destructive">{error.message}</div>}
        {!isLoading && !error && filtered.length === 0 && (
          <div className="text-center py-16 text-sm text-muted-foreground">
            {scans.length ? "No scans match your search." : isStaff ? "No scans yet." : "No reports yet. Reports appear once a doctor has reviewed your scan."}
          </div>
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
