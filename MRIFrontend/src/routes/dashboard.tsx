import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Activity, AlertTriangle, Brain, Upload, TrendingUp, ClipboardCheck, FileText, Loader2 } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { dashboardTour } from "@/lib/tours";
import { UncertainBadge } from "@/components/ScanVisuals";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { formatDate, riskColor, statusColor, STATUS_LABELS, useScans } from "@/lib/scans";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — NeuroScan" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { isStaff, role, profile } = useAuth();
  const navigate = useNavigate();
  const { data: scans = [], isLoading, error } = useScans();

  const total = scans.length;
  const tumors = scans.filter((s) => s.tumor_type !== "No tumor").length;
  const highRisk = scans.filter((s) => s.risk === "High" || s.risk === "Critical").length;
  const pending = scans.filter((s) => s.status === "pending_review").length;
  const avgConf = total ? Math.round(scans.reduce((a, b) => a + Number(b.confidence), 0) / total) : 0;

  const stats = isStaff
    ? [
        { label: "Total scans", value: total, icon: Activity },
        { label: "Tumors detected", value: tumors, icon: Brain },
        { label: role === "doctor" ? "Awaiting your review" : "Pending review", value: pending, icon: ClipboardCheck, status: "pending_review" as const },
        { label: "High risk cases", value: highRisk, icon: AlertTriangle },
      ]
    : [
        { label: "My reports", value: total, icon: FileText },
        { label: "Findings with tumor", value: tumors, icon: Brain },
        { label: "Latest report", value: total ? formatDate(scans[0].reviewed_at ?? scans[0].created_at) : "—", icon: Activity },
        { label: "Avg confidence", value: total ? `${avgConf}%` : "—", icon: TrendingUp },
      ];

  const recent = scans.slice(0, 8);

  return (
    <AppLayout
      title="Dashboard"
      subtitle={isStaff ? "Overview of recent MRI analyses" : `Welcome, ${profile?.full_name ?? ""}`}
      tour={dashboardTour(isStaff)}
      actions={
        isStaff ? (
          <Button asChild data-tour="dash-new">
            <Link to="/upload"><Upload className="h-4 w-4" /> New scan</Link>
          </Button>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-tour="dash-stats">
        {stats.map((s) => {
          const body = (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{s.label}</span>
                <s.icon className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight">{isLoading ? "…" : s.value}</div>
            </>
          );
          const cls = "p-5 rounded-xl border border-border bg-card";
          const style = { boxShadow: "var(--shadow-clinical)" };
          // the pending card opens the history already filtered to the scans waiting for review
          return "status" in s && s.status ? (
            <Link key={s.label} to="/history" search={{ status: s.status }} className={`${cls} hover:border-primary/40 transition`} style={style}>
              {body}
            </Link>
          ) : (
            <div key={s.label} className={cls} style={style}>{body}</div>
          );
        })}
      </div>

      <div data-tour="dash-recent" className="mt-8 rounded-xl border border-border bg-card overflow-hidden" style={{ boxShadow: "var(--shadow-clinical)" }}>
        <div className="p-5 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold">{isStaff ? "Recent scans" : "My recent reports"}</h2>
          <Link to="/history" className="text-sm text-primary hover:underline">View all</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left font-medium px-5 py-3">Scan ID</th>
                {isStaff && <th className="text-left font-medium px-5 py-3">Patient</th>}
                <th className="text-left font-medium px-5 py-3">Date</th>
                <th className="text-left font-medium px-5 py-3">Type</th>
                <th className="text-left font-medium px-5 py-3">Confidence</th>
                <th className="text-left font-medium px-5 py-3">Risk</th>
                {isStaff && <th className="text-left font-medium px-5 py-3">Status</th>}
              </tr>
            </thead>
            <tbody>
              {recent.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => navigate({ to: "/scans/$scanId", params: { scanId: s.id } })}
                  className="border-t border-border hover:bg-muted/30 transition cursor-pointer"
                >
                  <td className="px-5 py-3 font-mono text-xs">{s.scan_code}</td>
                  {isStaff && (
                    <td className="px-5 py-3">
                      <div className="font-medium">{s.patient?.full_name}</div>
                      <div className="text-xs text-muted-foreground">{s.patient?.patient_code}</div>
                    </td>
                  )}
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(s.created_at)}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">{s.tumor_type}{isStaff && <UncertainBadge scan={s} />}</div>
                  </td>
                  <td className="px-5 py-3">{Math.round(Number(s.confidence))}%</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${riskColor(s.risk)}`}>
                      {s.risk}
                    </span>
                  </td>
                  {isStaff && (
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${statusColor(s.status)}`}>
                        {STATUS_LABELS[s.status]}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {isLoading && (
            <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          )}
          {error && <div className="py-12 text-center text-sm text-destructive">{error.message}</div>}
          {!isLoading && !error && recent.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {isStaff ? "No scans yet. Upload an MRI to get started." : "No reports yet. Your reports appear here once a doctor has reviewed your scan."}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
