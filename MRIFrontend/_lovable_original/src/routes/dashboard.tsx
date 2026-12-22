import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, AlertTriangle, Brain, Upload, TrendingUp } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { mockScans, riskColor } from "@/lib/mockScans";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — NeuroScan" }] }),
  component: Dashboard,
});

function Dashboard() {
  const total = mockScans.length;
  const tumors = mockScans.filter((s) => s.tumorType !== "No tumor").length;
  const highRisk = mockScans.filter((s) => s.risk === "High" || s.risk === "Critical").length;
  const avgConf = Math.round(mockScans.reduce((a, b) => a + b.confidence, 0) / total);

  const stats = [
    { label: "Total scans", value: total, icon: Activity },
    { label: "Tumors detected", value: tumors, icon: Brain },
    { label: "High risk cases", value: highRisk, icon: AlertTriangle },
    { label: "Avg confidence", value: `${avgConf}%`, icon: TrendingUp },
  ];

  return (
    <AppLayout
      title="Dashboard"
      subtitle="Overview of recent MRI analyses"
      actions={
        <Button asChild>
          <Link to="/upload"><Upload className="h-4 w-4" /> New scan</Link>
        </Button>
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="p-5 rounded-xl border border-border bg-card"
            style={{ boxShadow: "var(--shadow-clinical)" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <s.icon className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-border bg-card overflow-hidden" style={{ boxShadow: "var(--shadow-clinical)" }}>
        <div className="p-5 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold">Recent scans</h2>
          <Link to="/history" className="text-sm text-primary hover:underline">View all</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left font-medium px-5 py-3">Scan ID</th>
                <th className="text-left font-medium px-5 py-3">Patient</th>
                <th className="text-left font-medium px-5 py-3">Date</th>
                <th className="text-left font-medium px-5 py-3">Type</th>
                <th className="text-left font-medium px-5 py-3">Confidence</th>
                <th className="text-left font-medium px-5 py-3">Risk</th>
              </tr>
            </thead>
            <tbody>
              {mockScans.map((s) => (
                <tr key={s.id} className="border-t border-border hover:bg-muted/30 transition">
                  <td className="px-5 py-3 font-mono text-xs">{s.id}</td>
                  <td className="px-5 py-3">
                    <div className="font-medium">{s.patientName}</div>
                    <div className="text-xs text-muted-foreground">{s.patientId}</div>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{s.date}</td>
                  <td className="px-5 py-3">{s.tumorType}</td>
                  <td className="px-5 py-3">{s.confidence}%</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${riskColor(s.risk)}`}>
                      {s.risk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
