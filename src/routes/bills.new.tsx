import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronLeft } from "lucide-react";
import { currentMonth } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/bills/new")({
  component: NewBill,
  validateSearch: (s: Record<string, unknown>) => ({ student: (s.student as string) || "" }),
  head: () => ({ meta: [{ title: "New Bill — VIBES STUDIO" }] }),
});

function NewBill() {
  const { student: preStudent } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id, name, monthly_fee")
        .order("name");
      return data ?? [];
    },
  });

  const [studentId, setStudentId] = useState(preStudent || "");
  const [billMonth, setBillMonth] = useState(currentMonth());
  const [amount, setAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");

  // Default the amount to the student's monthly fee on selection
  const onSelectStudent = (id: string) => {
    setStudentId(id);
    const s = students.find((x: any) => x.id === id);
    if (s && !amount) setAmount(Number(s.monthly_fee) || 0);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!studentId) throw new Error("Please select a student");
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
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill added");
      navigate({ to: "/bills" });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  return (
    <div className="space-y-4 max-w-xl">
      <Link to="/bills" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4" /> Back to bills
      </Link>
      <h1 className="text-2xl font-bold">New Bill</h1>
      <Card className="p-5 space-y-4">
        <div>
          <Label className="mb-1.5 block">Student</Label>
          <Select value={studentId} onValueChange={onSelectStudent}>
            <SelectTrigger><SelectValue placeholder="Select student…" /></SelectTrigger>
            <SelectContent>
              {students.map((s: any) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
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
          <div>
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
        </div>
        <div>
          <Label className="mb-1.5 block">Notes</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => navigate({ to: "/bills" })}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending} style={{ background: "var(--gradient-vibes)" }}>
            {save.isPending ? "Saving…" : "Save Bill"}
          </Button>
        </div>
      </Card>
    </div>
  );
}