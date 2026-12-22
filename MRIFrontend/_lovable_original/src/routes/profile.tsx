import { createFileRoute } from "@tanstack/react-router";
import { Mail, Building2, Shield, Save } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — NeuroScan" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <AppLayout title="Profile" subtitle="Manage your account and preferences">
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-border bg-card p-6 flex flex-col items-center text-center" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <div
            className="h-24 w-24 rounded-full flex items-center justify-center text-2xl font-bold text-primary-foreground"
            style={{ background: "var(--gradient-hero)" }}
          >
            DR
          </div>
          <h2 className="mt-4 text-lg font-semibold">Dr. Rahim Ahmed</h2>
          <p className="text-sm text-muted-foreground">Radiologist · NeuroScan workspace</p>
          <div className="mt-4 w-full grid grid-cols-3 gap-2 text-center">
            <Stat label="Scans" value="48" />
            <Stat label="Patients" value="32" />
            <Stat label="Days" value="120" />
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 space-y-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <div>
            <h3 className="font-semibold">Account information</h3>
            <p className="text-xs text-muted-foreground">Update your personal details.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field id="name" label="Full name" defaultValue="Dr. Rahim Ahmed" />
            <Field id="email" label="Email" icon={Mail} type="email" defaultValue="rahim@neuroscan.app" />
            <Field id="org" label="Organization" icon={Building2} defaultValue="City General Hospital" />
            <Field id="role" label="Role" icon={Shield} defaultValue="Radiologist" />
          </div>

          <div className="pt-4 border-t border-border">
            <h3 className="font-semibold">API connection</h3>
            <p className="text-xs text-muted-foreground">Set the endpoint for your tumor detection model.</p>
            <div className="mt-3 grid sm:grid-cols-2 gap-4">
              <Field id="api" label="API endpoint" defaultValue="https://your-api.com/predict" />
              <Field id="key" label="API key" type="password" defaultValue="sk_••••••••••••" />
            </div>
          </div>

          <div className="flex justify-end">
            <Button><Save className="h-4 w-4" /> Save changes</Button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function Field({ id, label, icon: Icon, type = "text", defaultValue }: {
  id: string; label: string; icon?: typeof Mail; type?: string; defaultValue?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground" />}
        {label}
      </Label>
      <Input id={id} type={type} defaultValue={defaultValue} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/40 p-3">
      <div className="text-lg font-bold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
