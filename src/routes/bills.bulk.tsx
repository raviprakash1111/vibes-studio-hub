import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ChevronLeft, Search } from "lucide-react";
import { currentMonth, formatINR } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/bills/bulk")({
  component: BulkBill,
  head: () => ({ meta: [{ title: "Bulk Add Bills — VIBES STUDIO" }] }),
});

function BulkBill() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id, name, batch, monthly_fee, status")
        .order("name");
      return data ?? [];
    },
  });

  const [billMonth, setBillMonth] = useState(currentMonth());
  const [amount, setAmount] = useState<number>(0);
  const [useStudentFee, setUseStudentFee] = useState(true);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    if (!q) return students as any[];
    const needle = q.toLowerCase();
    return (students as any[]).filter((s) =>
      [s.name, s.batch].filter(Boolean).join(" ").toLowerCase().includes(needle)
    );
  }, [students, q]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((s: any) => selected.has(s.id));
  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) filtered.forEach((s: any) => next.delete(s.id));
      else filtered.forEach((s: any) => next.add(s.id));
      return next;
    });
  };

  const selectContinuing = () => {
    setSelected(new Set((students as any[]).filter((s) => s.status === "continuing").map((s) => s.id)));
  };

  const totalPreview = useMemo(() => {
    return Array.from(selected).reduce((sum, id) => {
      const s = (students as any[]).find((x) => x.id === id);
      const fee = useStudentFee ? Number(s?.monthly_fee || 0) : Number(amount || 0);
      return sum + fee;
    }, 0);
  }, [selected, students, useStudentFee, amount]);

  const save = useMutation({
    mutationFn: async () => {
      if (selected.size === 0) throw new Error("Select at least one student");
      if (!billMonth) throw new Error("Pick a bill month");
      if (!paymentMode) throw new Error("Pick a payment mode");
      if (!useStudentFee && (!amount || amount <= 0))
        throw new Error("Enter a valid amount");
      const rows = Array.from(selected).map((id) => {
        const s = (students as any[]).find((x) => x.id === id);
        const amt = useStudentFee ? Number(s?.monthly_fee || 0) : Number(amount || 0);
        return {
          student_id: id,
          bill_month: billMonth,
          amount: amt,
          payment_date: paymentDate,
          payment_mode: paymentMode,
          notes: notes || null,
        };
      });
      const { error } = await supabase.from("bills").insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: (count) => {
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success(`${count} bills added`);
      navigate({ to: "/bills" });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const amountValid = useStudentFee || (amount > 0);
  const canSubmit =
    selected.size > 0 && !!billMonth && !!paymentMode && amountValid && !save.isPending;
  const blockingReason = !billMonth
    ? "Pick a bill month"
    : !paymentMode
    ? "Pick a payment mode"
    : !amountValid
    ? "Enter an amount (or use student fee)"
    : selected.size === 0
    ? "Select at least one student"
    : "";

  return (
    <div className="space-y-4 max-w-3xl">
      <Link to="/bills" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4" /> Back to bills
      </Link>
      <h1 className="text-2xl font-bold">Bulk Add Bills</h1>

      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1.5 block">Bill Month <span className="text-destructive">*</span></Label>
            <Input
              type="month"
              required
              value={billMonth}
              onChange={(e) => setBillMonth(e.target.value)}
              aria-invalid={!billMonth}
            />
          </div>
          <div>
            <Label className="mb-1.5 block">Payment Date</Label>
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Payment Mode <span className="text-destructive">*</span></Label>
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
          <div>
            <Label className="mb-1.5 block">
              Amount (₹) {!useStudentFee && <span className="text-destructive">*</span>}
            </Label>
            <Input
              type="number"
              min={0}
              value={amount}
              disabled={useStudentFee}
              onChange={(e) => setAmount(Number(e.target.value || 0))}
              aria-invalid={!amountValid}
              placeholder={useStudentFee ? "Using each student's fee" : "Enter amount"}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={useStudentFee} onCheckedChange={(v) => setUseStudentFee(!!v)} />
          Use each student's own monthly fee
        </label>
        <div>
          <Label className="mb-1.5 block">Notes (optional)</Label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Applied to all selected bills" />
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="font-semibold">Select students ({selected.size} selected)</div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={selectContinuing}>Continuing only</Button>
            <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm border-b pb-2">
          <Checkbox checked={allVisibleSelected} onCheckedChange={toggleAllVisible} />
          Select all visible
        </label>
        <div className="max-h-80 overflow-auto divide-y">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">No students found.</div>
          ) : (
            filtered.map((s: any) => (
              <label key={s.id} className="flex items-center gap-3 py-2 cursor-pointer">
                <Checkbox checked={selected.has(s.id)} onCheckedChange={() => toggle(s.id)} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{s.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {s.batch || "—"} · Fee {formatINR(Number(s.monthly_fee))}
                    {s.status !== "continuing" && " · stopped"}
                  </div>
                </div>
              </label>
            ))
          )}
        </div>
      </Card>

      <Card className="p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm">
          <div>
            <span className="text-muted-foreground">Total to add:</span>{" "}
            <span className="font-bold">{formatINR(totalPreview)}</span>{" "}
            <span className="text-muted-foreground">across {selected.size} students</span>
          </div>
          {blockingReason && (
            <div className="text-xs text-destructive mt-1">{blockingReason}</div>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate({ to: "/bills" })}>Cancel</Button>
          <Button
            onClick={() => save.mutate()}
            disabled={!canSubmit}
            style={{ background: "var(--gradient-vibes)" }}
          >
            {save.isPending ? "Adding…" : `Add ${selected.size} Bills`}
          </Button>
        </div>
      </Card>
    </div>
  );
}
