import { createFileRoute } from "@tanstack/react-router";
import { Mail, Building2, Shield, Save, Phone, Loader2, PlugZap, KeyRound, IdCard } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { profileTour } from "@/lib/tours";
import { ModelSelect } from "@/components/ModelSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkHealth, getApiUrl, getPreferredModel, setApiUrl, setPreferredModel } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePatients, useScans } from "@/lib/scans";
import { supabase } from "@/lib/supabase";
import { ROLE_LABELS } from "@/lib/types";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — NeuroScan" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { profile, user, isStaff, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const { data: scans = [] } = useScans();
  const { data: patients = [] } = usePatients();

  const [form, setForm] = useState({ full_name: "", organization: "", phone: "" });
  const [apiUrl, setApiUrlInput] = useState(getApiUrl());
  const [modelId, setModelId] = useState(getPreferredModel() ?? "");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (profile) setForm({ full_name: profile.full_name, organization: profile.organization ?? "", phone: profile.phone ?? "" });
  }, [profile]);

  if (!profile) return <AppLayout title="Profile">{null}</AppLayout>;

  const initials = profile.full_name.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  const days = Math.max(1, Math.round((Date.now() - new Date(profile.created_at).getTime()) / 86_400_000));
  const myPatient = patients.find((p) => p.user_id === profile.id);
  const stats = isStaff
    ? [
        { label: "Uploaded", value: scans.filter((s) => s.uploaded_by === profile.id).length },
        { label: profile.role === "doctor" ? "Reviewed" : "Patients", value: profile.role === "doctor" ? scans.filter((s) => s.reviewed_by === profile.id).length : patients.length },
        { label: "Days", value: days },
      ]
    : [
        { label: "Reports", value: scans.length },
        { label: "Tumor", value: scans.filter((s) => s.tumor_type !== "No tumor").length },
        { label: "Days", value: days },
      ];

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: form.full_name.trim(), organization: form.organization.trim() || null, phone: form.phone.trim() || null })
      .eq("id", profile.id);
    if (isStaff) {
      setApiUrl(apiUrl);
      if (modelId) setPreferredModel(modelId);
      qc.invalidateQueries({ queryKey: ["models"] });
    }
    setSaving(false);
    if (error) return toast.error("Could not save", { description: error.message });
    await refreshProfile();
    toast.success("Profile saved");
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const h = await checkHealth(apiUrl);
      toast.success("AI server connected", { description: `${h.models.length} model(s): ${h.models.join(", ")}` });
    } catch (err) {
      toast.error("Cannot reach AI server", { description: err instanceof Error ? err.message : apiUrl });
    } finally {
      setTesting(false);
    }
  };

  const changePassword = async () => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return toast.error("Could not change password", { description: error.message });
    setPassword("");
    toast.success("Password updated");
  };

  return (
    <AppLayout title="Profile" subtitle="Manage your account and preferences" tour={profileTour(isStaff)}>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-border bg-card p-6 flex flex-col items-center text-center h-fit" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <div
            className="h-24 w-24 rounded-full flex items-center justify-center text-2xl font-bold text-primary-foreground"
            style={{ background: "var(--gradient-hero)" }}
          >
            {initials}
          </div>
          <h2 className="mt-4 text-lg font-semibold">{profile.full_name}</h2>
          <p className="text-sm text-muted-foreground">
            {ROLE_LABELS[profile.role]}{profile.organization ? ` · ${profile.organization}` : " · NeuroScan workspace"}
          </p>
          <div className="mt-4 w-full grid grid-cols-3 gap-2 text-center">
            {stats.map((s) => <Stat key={s.label} label={s.label} value={String(s.value)} />)}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 space-y-6" style={{ boxShadow: "var(--shadow-clinical)" }}>
          <div>
            <h3 className="font-semibold">Account information</h3>
            <p className="text-xs text-muted-foreground">Update your personal details.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4" data-tour="prof-details">
            <Field id="name" label="Full name" value={form.full_name} onChange={(v) => setForm({ ...form, full_name: v })} />
            <Field id="email" label="Email" icon={Mail} type="email" value={user?.email ?? ""} disabled />
            {isStaff ? (
              <Field id="org" label="Organization" icon={Building2} value={form.organization} onChange={(v) => setForm({ ...form, organization: v })} />
            ) : (
              <Field id="pcode" label="Patient ID" icon={IdCard} value={myPatient?.patient_code ?? "—"} disabled />
            )}
            <Field id="role" label="Role" icon={Shield} value={ROLE_LABELS[profile.role]} disabled />
            <Field id="phone" label="Phone" icon={Phone} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
          </div>

          {isStaff && (
            <div className="pt-4 border-t border-border" data-tour="prof-api">
              <h3 className="font-semibold">AI model connection</h3>
              <p className="text-xs text-muted-foreground">The inference server that runs your trained tumor detection models, and the model selected by default.</p>
              <div className="mt-3 grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="api" className="flex items-center gap-1.5">API endpoint</Label>
                  <div className="flex gap-2">
                    <Input id="api" value={apiUrl} onChange={(e) => setApiUrlInput(e.target.value)} />
                    <Button type="button" variant="outline" size="icon" onClick={testConnection} disabled={testing} title="Test connection">
                      {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="default-model">Default model</Label>
                  <ModelSelect id="default-model" value={modelId} onChange={setModelId} />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button data-tour="prof-save" onClick={save} disabled={saving || !form.full_name.trim()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes
            </Button>
          </div>

          <div className="pt-4 border-t border-border">
            <h3 className="font-semibold">Change password</h3>
            <div className="mt-3 flex gap-2 max-w-md" data-tour="prof-password">
              <Input type="password" placeholder="New password (min 6 characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="outline" onClick={changePassword} disabled={password.length < 6}>
                <KeyRound className="h-4 w-4" /> Update
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function Field({ id, label, icon: Icon, type = "text", value, onChange, disabled }: {
  id: string; label: string; icon?: typeof Mail; type?: string; value: string; onChange?: (v: string) => void; disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5">
        {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground" />}
        {label}
      </Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange?.(e.target.value)} disabled={disabled} />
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
