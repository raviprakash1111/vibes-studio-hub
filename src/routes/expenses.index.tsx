import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2, Plus, Pencil, Tags, Check, X } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/expenses/")({
  component: Expenses,
  head: () => ({ meta: [{ title: "Expenses — VIBES STUDIO" }] }),
});

const MODES = ["Cash", "UPI", "Bank Transfer", "Card"];

function Expenses() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    expense_date: today,
    category: "General",
    amount: "",
    payment_mode: "Cash",
    notes: "",
  });
  const [monthFilter, setMonthFilter] = useState<string>("all");

  const { data: categories = [] } = useQuery({
    queryKey: ["expense_categories"],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("expense_categories")
        .select("*")
        .order("name");
      return data ?? [];
    },
  });
  const categoryNames = useMemo(
    () => (categories as any[]).map((c) => c.name),
    [categories]
  );

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data } = await supabase
        .from("expenses")
        .select("*")
        .order("expense_date", { ascending: false });
      return data ?? [];
    },
  });

  const addMut = useMutation({
    mutationFn: async () => {
      const amt = Number(form.amount);
      if (!amt || amt <= 0) throw new Error("Enter a valid amount");
      const { error } = await supabase.from("expenses").insert({
        expense_date: form.expense_date,
        category: form.category,
        amount: amt,
        payment_mode: form.payment_mode,
        notes: form.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Expense added");
      setForm({ ...form, amount: "", notes: "" });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    (expenses as any[]).forEach((e) => e.expense_date && set.add(e.expense_date.slice(0, 7)));
    return Array.from(set).sort().reverse();
  }, [expenses]);

  const filtered = useMemo(
    () => (expenses as any[]).filter((e) => monthFilter === "all" || e.expense_date?.startsWith(monthFilter)),
    [expenses, monthFilter]
  );

  const total = filtered.reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Expenses</h1>

      <Card className="p-4 space-y-3">
        <h2 className="font-semibold flex items-center gap-2"><Plus className="w-4 h-4" /> Add Expense</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Date</Label>
            <Input type="date" value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
          </div>
          <div>
            <Label>Amount (₹)</Label>
            <Input type="number" min="0" step="1" value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <Label>Category</Label>
            <div className="flex gap-2">
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(categoryNames.length ? categoryNames : ["General"]).map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <CategoryManager />
            </div>
          </div>
          <div>
            <Label>Payment Mode</Label>
            <Select value={form.payment_mode} onValueChange={(v) => setForm({ ...form, payment_mode: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Notes</Label>
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <Button onClick={() => addMut.mutate()} disabled={addMut.isPending}
          style={{ background: "var(--gradient-vibes)" }}>
          Add Expense
        </Button>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <h2 className="font-semibold">All Expenses</h2>
          <div className="flex items-center gap-2">
            <Select value={monthFilter} onValueChange={setMonthFilter}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All months</SelectItem>
                {monthOptions.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="text-sm">Total: <span className="font-bold">{formatINR(total)}</span></div>
          </div>
        </div>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center">
            <Plus className="w-6 h-6 mx-auto text-muted-foreground mb-2" />
            <div className="text-sm font-medium">
              {monthFilter === "all" ? "No expenses yet" : `No expenses in ${monthLabel(monthFilter)}`}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Add an expense using the form above.
            </div>
          </div>
        ) : (
          <div className="divide-y">
            {filtered.map((e: any) => (
              <div key={e.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{e.category} · {formatINR(Number(e.amount))}</div>
                  <div className="text-xs text-muted-foreground">
                    {e.expense_date} · {e.payment_mode}{e.notes ? ` · ${e.notes}` : ""}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => delMut.mutate(e.id)}>
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}