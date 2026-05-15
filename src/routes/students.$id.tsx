import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ChevronLeft, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";
import { toast } from "sonner";
import { StudentForm } from "@/components/StudentForm";
import { downloadReceiptPDF } from "@/lib/pdf";
import { computeDues } from "@/lib/dues";

export const Route = createFileRoute("/students/$id")({
  component: StudentDetail,
  head: () => ({ meta: [{ title: "Student — VIBES STUDIO" }] }),
});

function StudentDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const { data: student, isLoading } = useQuery({
    queryKey: ["student", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: bills = [] } = useQuery({
    queryKey: ["student-bills", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("*")
        .eq("student_id", id)
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const delStudent = useMutation({
    mutationFn: async () => {
      await supabase.from("bills").delete().eq("student_id", id);
      const { error } = await supabase.from("students").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Student deleted");
      navigate({ to: "/students" });
    },
  });

  const delBill = useMutation({
    mutationFn: async (billId: string) => {
      const { error } = await supabase.from("bills").delete().eq("id", billId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-bills", id] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill deleted");
    },
  });

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!student) return <div className="p-8 text-muted-foreground">Student not found.</div>;

  const totalPaid = bills.reduce((s: number, b: any) => s + Number(b.amount), 0);
  const dues = computeDues(student as any, bills as any);

  if (editing) {
    return (
      <div className="space-y-4 max-w-3xl">
        <button onClick={() => setEditing(false)} className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="w-4 h-4" /> Back to profile
        </button>
        <h1 className="text-2xl font-bold">Edit Student</h1>
        <StudentForm initial={student as any} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link to="/students" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4" /> Back to students
      </Link>

      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{student.name}</h1>
          <div className="text-sm text-muted-foreground">
            {student.batch || "—"} · {student.phone || "no phone"} · joined {student.joining_date}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="w-4 h-4 mr-1" /> Edit
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive">
                <Trash2 className="w-4 h-4 mr-1" /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this student?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will also delete all their bill history. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => delStudent.mutate()}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Stat label="Monthly Fee" value={formatINR(Number(student.monthly_fee))} />
        <Stat label="Total Paid" value={formatINR(totalPaid)} />
        <Stat
          label={dues.unpaidCount > 0 ? `${dues.unpaidCount} Months Due` : "Up to date"}
          value={dues.unpaidCount > 0 ? formatINR(dues.unpaidAmount) : "✓"}
        />
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Profile</h2>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <Info label="Age" value={student.age ?? "—"} />
          <Info label="Phone" value={student.phone || "—"} />
          <Info label="Dance Style / Batch" value={student.batch || "—"} />
          <Info label="Joining Date" value={student.joining_date} />
          <Info
            label="Class Status"
            value={
              <Badge variant={student.status === "continuing" ? "secondary" : "outline"}>
                {student.status === "continuing" ? "Continuing" : "Stopped"}
              </Badge>
            }
          />
          <Info
            label="Admission Fee"
            value={
              <span className="flex items-center gap-2">
                {formatINR(Number(student.admission_fee))}
                <Badge variant={student.admission_paid ? "default" : "destructive"}>
                  {student.admission_paid ? "Paid" : "Due"}
                </Badge>
              </span>
            }
          />
          <div className="md:col-span-2">
            <div className="text-xs text-muted-foreground mb-1">Notes</div>
            <div className="whitespace-pre-wrap">{student.notes || "—"}</div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Monthly Status</h2>
          <span className="text-xs text-muted-foreground">From joining to today</span>
        </div>
        {dues.months.length === 0 ? (
          <div className="text-sm text-muted-foreground">No months tracked yet.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {dues.months.map((m) => (
              <div
                key={m.month}
                className={`rounded-md border p-2 text-sm flex items-center justify-between ${
                  m.paid ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"
                }`}
              >
                <span>{monthLabel(m.month)}</span>
                <Badge variant={m.paid ? "default" : "destructive"}>{m.paid ? "Paid" : "Due"}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Bill / Payment History</h2>
          <AddBillDialog studentId={id} defaultAmount={Number(student.monthly_fee)} />
        </div>
        {bills.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground text-sm">No payments recorded yet.</div>
        ) : (
          <div className="divide-y">
            {bills.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">{monthLabel(b.bill_month)}</div>
                  <div className="text-xs text-muted-foreground">
                    Paid on {b.payment_date}
                    {b.notes ? ` · ${b.notes}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge variant="outline">{b.payment_mode}</Badge>
                  <div className="font-semibold">{formatINR(Number(b.amount))}</div>
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Download receipt PDF"
                    onClick={() => downloadReceiptPDF({ ...b, students: { name: student.name, batch: student.batch } }, student.name)}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="icon" variant="ghost">
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this bill?</AlertDialogTitle>
                        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => delBill.mutate(b.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div>{value}</div>
    </div>
  );
}

function AddBillDialog({ studentId, defaultAmount }: { studentId: string; defaultAmount: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(defaultAmount || 0);
  const [billMonth, setBillMonth] = useState(currentMonth());
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("bills").insert({
        student_id: studentId,
        bill_month: billMonth,
        amount,
        payment_date: paymentDate,
        payment_mode: paymentMode,
        notes: notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-bills", studentId] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill added");
      setOpen(false);
      setNotes("");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to add"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button style={{ background: "var(--gradient-vibes)" }}>
          <Plus className="w-4 h-4 mr-1" /> Add Bill
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Payment</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label className="mb-1.5 block">Bill Month</Label>
            <Input type="month" value={billMonth} onChange={(e) => setBillMonth(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Amount (₹)</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value || 0))} />
          </div>
          <div>
            <Label className="mb-1.5 block">Payment Date</Label>
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label className="mb-1.5 block">Payment Mode</Label>
            <Select value={paymentMode} onValueChange={setPaymentMode}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="UPI">UPI</SelectItem>
                <SelectItem value="Card">Card</SelectItem>
                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label className="mb-1.5 block">Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => add.mutate()} disabled={add.isPending} style={{ background: "var(--gradient-vibes)" }}>
            {add.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}