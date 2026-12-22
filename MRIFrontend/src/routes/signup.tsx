import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { Brain, ScanLine, Stethoscope, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/signup")({
  head: () => ({ meta: [{ title: "Create account — NeuroScan" }] }),
  component: SignupPage,
});

const roles: { value: Role; label: string; desc: string; icon: typeof Brain }[] = [
  { value: "patient", label: "Patient", desc: "View my reports", icon: UserRound },
  { value: "doctor", label: "Doctor", desc: "Review & diagnose", icon: Stethoscope },
  { value: "mri_technician", label: "MRI Technician", desc: "Upload & analyze", icon: ScanLine },
];

function SignupPage() {
  const navigate = useNavigate();
  const { session, signUp } = useAuth();
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState<Role>("patient");
  const [form, setForm] = useState({ name: "", email: "", password: "", organization: "", staffCode: "" });
  const [error, setError] = useState<string | null>(null);

  if (session) return <Navigate to="/dashboard" />;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { needsConfirmation, grantedRole } = await signUp({
        fullName: form.name,
        email: form.email,
        password: form.password,
        role,
        organization: role === "patient" ? "" : form.organization,
        staffCode: role === "patient" ? "" : form.staffCode,
      });
      if (needsConfirmation) {
        toast.success("Account created", {
          description: role === "patient"
            ? "Check your email to confirm your account, then sign in."
            : "Check your email to confirm your account. If the staff code was wrong, the account is created as a patient account.",
        });
        navigate({ to: "/login" });
      } else {
        if (role !== "patient" && grantedRole === "patient") {
          toast.warning("Created as a patient account", {
            description: "The staff access code was not accepted. Ask your administrator for the correct code.",
          });
        }
        navigate({ to: "/dashboard" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between p-12" style={{ background: "var(--gradient-hero)" }}>
        <Link to="/" className="flex items-center gap-2 text-primary-foreground">
          <Brain className="h-6 w-6" />
          <span className="font-semibold">NeuroScan</span>
        </Link>
        <div className="text-primary-foreground/90">
          <h2 className="text-3xl font-bold">Start detecting tumors in seconds.</h2>
          <p className="mt-3 text-primary-foreground/70">Create a free account to upload MRI scans and save patient history.</p>
        </div>
        <div className="text-xs text-primary-foreground/60">For research use only.</div>
      </div>

      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
          <p className="mt-2 text-sm text-muted-foreground">Set up your NeuroScan workspace.</p>

          {!isSupabaseConfigured && (
            <div className="mt-6 rounded-lg border border-warning/40 bg-warning/15 p-3 text-xs text-warning-foreground">
              Supabase is not connected yet. Add your keys to <code className="font-mono">.env</code> to enable sign up.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label>I am a</Label>
              <div className="grid grid-cols-3 gap-2">
                {roles.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setRole(r.value)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition",
                      role === r.value ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"
                    )}
                  >
                    <r.icon className={cn("h-4 w-4", role === r.value ? "text-primary" : "text-muted-foreground")} />
                    <div className="mt-2 text-xs font-medium leading-tight">{r.label}</div>
                    <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">{r.desc}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" required value={form.name} onChange={set("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={form.email} onChange={set("email")} />
              {role === "patient" && (
                <p className="text-xs text-muted-foreground">Use the email you gave the hospital so your existing reports are linked.</p>
              )}
            </div>
            {role !== "patient" && (
              <div className="space-y-2">
                <Label htmlFor="org">Hospital / organization</Label>
                <Input id="org" value={form.organization} onChange={set("organization")} placeholder="City General Hospital" />
              </div>
            )}
            {role !== "patient" && (
              <div className="space-y-2">
                <Label htmlFor="staffcode">Staff access code</Label>
                <Input id="staffcode" required autoComplete="off" value={form.staffCode} onChange={set("staffCode")} />
                <p className="text-xs text-muted-foreground">Doctor and technician accounts need the code from your administrator. Without it the account is created as a patient account.</p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required minLength={6} value={form.password} onChange={set("password")} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading || !isSupabaseConfigured}>
              {loading ? "Creating..." : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-sm text-center text-muted-foreground">
            Already have an account? <Link to="/login" className="text-primary hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
