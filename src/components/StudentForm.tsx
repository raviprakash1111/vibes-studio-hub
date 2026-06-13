import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

type Student = {
  id?: string;
  name: string;
  phone: string | null;
  age: number | null;
  batch: string | null;
  joining_date: string;
  monthly_fee: number;
  admission_fee: number;
  admission_paid: boolean;
  status: string;
  notes: string | null;
};

export function StudentForm({ initial }: { initial?: Partial<Student> }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Student>(() => ({
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    age: initial?.age ?? null,
    batch: initial?.batch ?? "",
    joining_date: initial?.joining_date ?? new Date().toISOString().slice(0, 10),
    monthly_fee: initial?.monthly_fee ?? 0,
    admission_fee: initial?.admission_fee ?? 0,
    admission_paid: initial?.admission_paid ?? false,
    status: initial?.status ?? "continuing",
    notes: initial?.notes ?? "",
  }));

  const set = <K extends keyof Student>(k: K, v: Student[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Name is required");
      const payload = { ...form, phone: form.phone || null, batch: form.batch || null, notes: form.notes || null };
      if (initial?.id) {
        const { error } = await supabase.from("students").update(payload).eq("id", initial.id);
        if (error) throw error;
        return initial.id;
      } else {
        const { data, error } = await supabase.from("students").insert(payload).select("id").single();
        if (error) throw error;
        return data.id;
      }
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["student", id] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success(initial ? "Student updated" : "Student added");
      navigate({ to: "/students/$id", params: { id } });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to save"),
  });

  return (
    <Card className="p-5">
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Full Name *">
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Student name" />
        </Field>
        <Field label="Phone">
          <Input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="Phone number" />
        </Field>
        <Field label="Age">
          <Input
            type="number"
            value={form.age ?? ""}
            onChange={(e) => set("age", e.target.value ? Number(e.target.value) : null)}
          />
        </Field>
        <Field label="Dance Style / Batch">
          <Input value={form.batch ?? ""} onChange={(e) => set("batch", e.target.value)} placeholder="e.g. Hip Hop - Evening" />
        </Field>
        <Field label="Joining Date">
          <Input type="date" value={form.joining_date} onChange={(e) => set("joining_date", e.target.value)} />
        </Field>
        <Field label="Status">
          <Select value={form.status} onValueChange={(v) => set("status", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="continuing">Continuing class</SelectItem>
              <SelectItem value="stopped">Stopped class</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Monthly Fee (₹)">
          <Input
            type="number"
            value={form.monthly_fee}
            onChange={(e) => set("monthly_fee", Number(e.target.value || 0))}
          />
        </Field>
        <Field label="Admission Fee (₹)">
          <Input
            type="number"
            value={form.admission_fee}
            onChange={(e) => set("admission_fee", Number(e.target.value || 0))}
          />
        </Field>
        <div className="flex items-center justify-between rounded-md border p-3 md:col-span-2">
          <div>
            <div className="font-medium">Admission Fee Paid</div>
            <div className="text-xs text-muted-foreground">Toggle on once the admission fee is collected.</div>
          </div>
          <Switch checked={form.admission_paid} onCheckedChange={(v) => set("admission_paid", v)} />
        </div>
        <Field label="Notes" className="md:col-span-2">
          <Textarea value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={3} />
        </Field>
      </div>
      <div className="flex gap-2 mt-5">
        <Button onClick={() => save.mutate()} disabled={save.isPending} style={{ background: "var(--gradient-vibes)" }}>
          {save.isPending ? "Saving…" : initial ? "Save Changes" : "Add Student"}
        </Button>
        <Button variant="outline" onClick={() => navigate({ to: "/students" })}>Cancel</Button>
      </div>
    </Card>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block">{label}</Label>
      {children}
    </div>
  );
}