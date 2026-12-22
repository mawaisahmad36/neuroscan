import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, UserPlus, Loader2, Link2, ChevronRight } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { PATIENTS_TOUR } from "@/lib/tours";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate, useCreatePatient, usePatients } from "@/lib/scans";

export const Route = createFileRoute("/patients")({
  head: () => ({ meta: [{ title: "Patients — NeuroScan" }] }),
  component: PatientsPage,
});

function PatientsPage() {
  const [q, setQ] = useState("");
  const { data: patients = [], isLoading, error } = usePatients();

  const needle = q.toLowerCase();
  const filtered = patients.filter(
    (p) =>
      p.full_name.toLowerCase().includes(needle) ||
      p.patient_code.toLowerCase().includes(needle) ||
      (p.email ?? "").toLowerCase().includes(needle)
  );

  return (
    <AppLayout
      title="Patients"
      subtitle="Everyone registered in your workspace"
      allow={["doctor", "mri_technician"]}
      actions={<AddPatientDialog />}
      tour={PATIENTS_TOUR}
    >
      <div className="relative w-full max-w-md mb-6" data-tour="pat-search">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, patient ID or email" className="pl-9" />
      </div>

      <div data-tour="pat-table" className="rounded-xl border border-border bg-card overflow-hidden" style={{ boxShadow: "var(--shadow-clinical)" }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left font-medium px-5 py-3">Patient ID</th>
                <th className="text-left font-medium px-5 py-3">Name</th>
                <th className="text-left font-medium px-5 py-3">Email</th>
                <th className="text-left font-medium px-5 py-3">Account</th>
                <th className="text-left font-medium px-5 py-3">Scans</th>
                <th className="text-left font-medium px-5 py-3">Registered</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-t border-border hover:bg-muted/30 transition">
                  <td className="px-5 py-3 font-mono text-xs">{p.patient_code}</td>
                  <td className="px-5 py-3 font-medium">{p.full_name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.email ?? "—"}</td>
                  <td className="px-5 py-3">
                    {p.user_id ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border bg-success/15 text-success border-success/30">
                        <Link2 className="h-3 w-3" /> Linked
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">No login</span>
                    )}
                  </td>
                  <td className="px-5 py-3">{p.scans?.[0]?.count ?? 0}</td>
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(p.created_at)}</td>
                  <td className="px-5 py-3 text-right">
                    <Link to="/history" search={{ q: p.patient_code }} className="inline-flex items-center gap-1 text-primary text-xs hover:underline">
                      Scans <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {isLoading && <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
          {error && <div className="py-12 text-center text-sm text-destructive">{error.message}</div>}
          {!isLoading && !error && filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {patients.length ? "No patients match your search." : "No patients yet. They are added when you save a scan, or with Add patient."}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function AddPatientDialog() {
  const [open, setOpen] = useState(false);
  const empty = { full_name: "", email: "", date_of_birth: "", gender: "", phone: "" };
  const [form, setForm] = useState(empty);
  const create = useCreatePatient();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate(
      {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase() || null,
        date_of_birth: form.date_of_birth || null,
        gender: (form.gender || null) as "male" | "female" | "other" | null,
        phone: form.phone.trim() || null,
      },
      {
        onSuccess: (p) => {
          toast.success(`Patient ${p.patient_code} added`);
          setForm(empty);
          setOpen(false);
        },
        onError: (err) =>
          toast.error("Could not add patient", {
            description: err.message.includes("patients_email_key") ? "A patient with this email already exists." : err.message,
          }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-tour="pat-add"><UserPlus className="h-4 w-4" /> Add patient</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Add patient</DialogTitle>
            <DialogDescription>A patient ID is generated automatically. Add an email so the patient can sign up and see their reports.</DialogDescription>
          </DialogHeader>
          <div className="my-6 grid grid-cols-2 gap-4">
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="np-name">Full name</Label>
              <Input id="np-name" required value={form.full_name} onChange={set("full_name")} />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="np-email">Email</Label>
              <Input id="np-email" type="email" value={form.email} onChange={set("email")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-dob">Date of birth</Label>
              <Input id="np-dob" type="date" value={form.date_of_birth} onChange={set("date_of_birth")} />
            </div>
            <div className="space-y-1.5">
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="np-phone">Phone</Label>
              <Input id="np-phone" value={form.phone} onChange={set("phone")} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Add patient
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
