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
import {
  Trash2, Plus, Pencil, Tags, Check, X,
  Tag, Home, Wallet, Zap, Wrench, Megaphone, Hammer, Package,
  Coffee, Car, ShoppingCart, Utensils, Briefcase, Gift, Heart, Book,
} from "lucide-react";
import { cn } from "@/lib/utils";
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

const ICONS: Record<string, any> = {
  Tag, Home, Wallet, Zap, Wrench, Megaphone, Hammer, Package,
  Coffee, Car, ShoppingCart, Utensils, Briefcase, Gift, Heart, Book,
};
const ICON_NAMES = Object.keys(ICONS);

const COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  slate:   { bg: "bg-slate-100",   text: "text-slate-700",   dot: "bg-slate-500" },
  red:     { bg: "bg-red-100",     text: "text-red-700",     dot: "bg-red-500" },
  orange:  { bg: "bg-orange-100",  text: "text-orange-700",  dot: "bg-orange-500" },
  amber:   { bg: "bg-amber-100",   text: "text-amber-700",   dot: "bg-amber-500" },
  yellow:  { bg: "bg-yellow-100",  text: "text-yellow-700",  dot: "bg-yellow-500" },
  green:   { bg: "bg-green-100",   text: "text-green-700",   dot: "bg-green-500" },
  emerald: { bg: "bg-emerald-100", text: "text-emerald-700", dot: "bg-emerald-500" },
  teal:    { bg: "bg-teal-100",    text: "text-teal-700",    dot: "bg-teal-500" },
  sky:     { bg: "bg-sky-100",     text: "text-sky-700",     dot: "bg-sky-500" },
  blue:    { bg: "bg-blue-100",    text: "text-blue-700",    dot: "bg-blue-500" },
  indigo:  { bg: "bg-indigo-100",  text: "text-indigo-700",  dot: "bg-indigo-500" },
  violet:  { bg: "bg-violet-100",  text: "text-violet-700",  dot: "bg-violet-500" },
  purple:  { bg: "bg-purple-100",  text: "text-purple-700",  dot: "bg-purple-500" },
  pink:    { bg: "bg-pink-100",    text: "text-pink-700",    dot: "bg-pink-500" },
  rose:    { bg: "bg-rose-100",    text: "text-rose-700",    dot: "bg-rose-500" },
};
const COLOR_NAMES = Object.keys(COLORS);

function CategoryBadge({ category, size = "sm" }: { category: any; size?: "sm" | "md" }) {
  const Icon = ICONS[category?.icon] ?? Tag;
  const c = COLORS[category?.color] ?? COLORS.slate;
  const dims = size === "md" ? "w-9 h-9" : "w-7 h-7";
  const ic = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  return (
    <span className={cn("inline-flex items-center justify-center rounded-md", dims, c.bg, c.text)}>
      <Icon className={ic} />
    </span>
  );
}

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
  const categoryMap = useMemo(() => {
    const m: Record<string, any> = {};
    (categories as any[]).forEach((c) => { m[c.name] = c; });
    return m;
  }, [categories]);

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
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryBadge category={categoryMap[e.category]} size="md" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{e.category} · {formatINR(Number(e.amount))}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {e.expense_date} · {e.payment_mode}{e.notes ? ` · ${e.notes}` : ""}
                    </div>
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

function CategoryManager() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("Tag");
  const [newColor, setNewColor] = useState("slate");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("Tag");
  const [editColor, setEditColor] = useState("slate");

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["expense_categories"],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("expense_categories")
        .select("*")
        .order("name");
      return data ?? [];
    },
  });

  const { data: expenseRows = [] } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data } = await supabase.from("expenses").select("category, amount");
      return data ?? [];
    },
  });

  const usage = useMemo(() => {
    const m: Record<string, { count: number; total: number }> = {};
    (expenseRows as any[]).forEach((e) => {
      const k = e.category ?? "";
      if (!m[k]) m[k] = { count: 0, total: 0 };
      m[k].count += 1;
      m[k].total += Number(e.amount) || 0;
    });
    return m;
  }, [expenseRows]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["expense_categories"] });
  };

  const addMut = useMutation({
    mutationFn: async () => {
      const name = newName.trim();
      if (!name) throw new Error("Enter a name");
      const { error } = await (supabase as any)
        .from("expense_categories").insert({ name, icon: newIcon, color: newColor });
      if (error) throw error;
    },
    onSuccess: () => { setNewName(""); setNewIcon("Tag"); setNewColor("slate"); invalidate(); toast.success("Category added"); },
    onError: (e: any) => toast.error(e.message ?? "Could not add"),
  });

  const renameMut = useMutation({
    mutationFn: async ({ id, oldName, name, icon, color }: { id: string; oldName: string; name: string; icon: string; color: string }) => {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Name required");
      const { error } = await (supabase as any)
        .from("expense_categories").update({ name: trimmed, icon, color }).eq("id", id);
      if (error) throw error;
      // Cascade rename existing expenses to the new label
      if (trimmed !== oldName) {
        await supabase.from("expenses").update({ category: trimmed }).eq("category", oldName);
      }
    },
    onSuccess: () => {
      setEditingId(null);
      invalidate();
      qc.invalidateQueries({ queryKey: ["expenses"] });
      toast.success("Updated");
    },
    onError: (e: any) => toast.error(e.message ?? "Could not rename"),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from("expense_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Deleted"); },
    onError: (e: any) => toast.error(e.message ?? "Could not delete"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="icon" title="Manage categories">
          <Tags className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Expense Categories</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 border rounded-md p-3">
          <div className="flex gap-2 items-center">
            <CategoryBadge category={{ icon: newIcon, color: newColor }} size="md" />
            <Input
              placeholder="New category name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addMut.mutate(); }}
            />
            <Button onClick={() => addMut.mutate()} disabled={addMut.isPending}>
              <Plus className="w-4 h-4 mr-1" /> Add
            </Button>
          </div>
          <IconPicker value={newIcon} onChange={setNewIcon} />
          <ColorPicker value={newColor} onChange={setNewColor} />
        </div>
        <div className="divide-y max-h-80 overflow-y-auto">
          {isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (categories as any[]).length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">No categories yet.</div>
          ) : (
            (categories as any[]).map((c: any) => (
              <div key={c.id} className="py-2">
                {editingId === c.id ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <CategoryBadge category={{ icon: editIcon, color: editColor }} size="md" />
                      <Input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") renameMut.mutate({ id: c.id, oldName: c.name, name: editName, icon: editIcon, color: editColor });
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <Button size="icon" variant="ghost"
                        onClick={() => renameMut.mutate({ id: c.id, oldName: c.name, name: editName, icon: editIcon, color: editColor })}>
                        <Check className="w-4 h-4 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => setEditingId(null)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    <IconPicker value={editIcon} onChange={setEditIcon} />
                    <ColorPicker value={editColor} onChange={setEditColor} />
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <CategoryBadge category={c} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{c.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {(usage[c.name]?.count ?? 0)} {(usage[c.name]?.count ?? 0) === 1 ? "expense" : "expenses"} · {formatINR(usage[c.name]?.total ?? 0)}
                      </div>
                    </div>
                    <Button size="icon" variant="ghost"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditName(c.name);
                        setEditIcon(c.icon ?? "Tag");
                        setEditColor(c.color ?? "slate");
                      }}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => delMut.mutate(c.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {ICON_NAMES.map((name) => {
        const Icon = ICONS[name];
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            onClick={() => onChange(name)}
            className={cn(
              "w-7 h-7 inline-flex items-center justify-center rounded-md border",
              active ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted"
            )}
            title={name}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {COLOR_NAMES.map((name) => {
        const c = COLORS[name];
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            onClick={() => onChange(name)}
            className={cn(
              "w-6 h-6 rounded-full border-2",
              c.dot,
              active ? "border-foreground" : "border-transparent"
            )}
            title={name}
          />
        );
      })}
    </div>
  );
}