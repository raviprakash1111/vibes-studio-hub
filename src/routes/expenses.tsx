import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus,
  Trash2,
  DollarSign,
  TrendingDown,
  Calendar,
  Pencil,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { formatINR } from "@/lib/format";

export const Route = createFileRoute("/expenses")({
  component: ExpensesPage,
  head: () => ({ meta: [{ title: "Expense Management — VIBES STUDIO" }] }),
});

const EXPENSE_CATEGORIES = [
  "Rent",
  "Instructor Wages",
  "Marketing Ads",
  "Electricity",
  "Other",
];

function ExpensesPage() {
  const qc = useQueryClient();
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any>(null);

  // Form states
  const [formData, setFormData] = useState({
    category: "Rent",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  // Filters State
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [timeFilter, setTimeFilter] = useState("current-month");

  // Queries
  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .order("expense_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Filter computations
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp: any) => {
      // 1. Category Filter
      if (categoryFilter !== "all" && exp.category !== categoryFilter) {
        return false;
      }
      // 2. Search Text
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const notesMatch = exp.notes?.toLowerCase().includes(query);
        const categoryMatch = exp.category.toLowerCase().includes(query);
        if (!notesMatch && !categoryMatch) return false;
      }
      // 3. Time Filter
      if (timeFilter === "current-month") {
        const currentYM = new Date().toISOString().slice(0, 7); // "YYYY-MM"
        return exp.expense_date.startsWith(currentYM);
      } else if (timeFilter === "last-3-months") {
        const limitDate = new Date();
        limitDate.setMonth(limitDate.getMonth() - 3);
        return new Date(exp.expense_date) >= limitDate;
      }
      return true;
    });
  }, [expenses, categoryFilter, searchQuery, timeFilter]);

  // Totals & KPI Metrics
  const metrics = useMemo(() => {
    const totalAll = expenses.reduce((sum: number, exp: any) => sum + Number(exp.amount), 0);

    const currentYM = new Date().toISOString().slice(0, 7);
    const totalMonth = expenses
      .filter((exp: any) => exp.expense_date.startsWith(currentYM))
      .reduce((sum: number, exp: any) => sum + Number(exp.amount), 0);

    // Find highest spend category
    const catMap: Record<string, number> = {};
    expenses.forEach((exp: any) => {
      catMap[exp.category] = (catMap[exp.category] || 0) + Number(exp.amount);
    });

    let highestCat = "—";
    let highestAmt = 0;
    Object.keys(catMap).forEach((cat) => {
      if (catMap[cat] > highestAmt) {
        highestAmt = catMap[cat];
        highestCat = cat;
      }
    });

    const highestCatLabel = highestAmt > 0 ? `${highestCat} (${formatINR(highestAmt)})` : "—";

    return { totalAll, totalMonth, highestCatLabel };
  }, [expenses]);

  // Mutations
  const addExpense = useMutation({
    mutationFn: async (payload: any) => {
      const { error } = await supabase.from("expenses").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["analytics-expenses"] });
      setExpenseDialogOpen(false);
      resetForm();
      toast.success("Expense recorded successfully");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to record expense");
    },
  });

  const updateExpense = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const { error } = await supabase.from("expenses").update(payload).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["analytics-expenses"] });
      setExpenseDialogOpen(false);
      setEditingExpense(null);
      resetForm();
      toast.success("Expense updated successfully");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to update expense");
    },
  });

  const deleteExpense = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["analytics-expenses"] });
      toast.success("Expense deleted");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to delete expense");
    },
  });

  const resetForm = () => {
    setFormData({
      category: "Rent",
      amount: "",
      expense_date: new Date().toISOString().slice(0, 10),
      notes: "",
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountVal = Number(formData.amount);
    if (isNaN(amountVal) || amountVal <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const payload = {
      category: formData.category,
      amount: amountVal,
      expense_date: formData.expense_date,
      notes: formData.notes || null,
    };

    if (editingExpense) {
      updateExpense.mutate({ id: editingExpense.id, payload });
    } else {
      addExpense.mutate(payload);
    }
  };

  const handleEditClick = (exp: any) => {
    setEditingExpense(exp);
    setFormData({
      category: exp.category,
      amount: String(exp.amount),
      expense_date: exp.expense_date,
      notes: exp.notes || "",
    });
    setExpenseDialogOpen(true);
  };

  const categoryBadges: Record<string, string> = {
    Rent: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200",
    "Instructor Wages": "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200",
    "Marketing Ads": "bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300 border border-pink-200",
    Electricity: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-200",
    Other: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-300 border border-slate-200",
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <TrendingDown className="w-6 h-6 animate-pulse" /> Studio Expense Management
        </h1>
        <p className="opacity-90 mt-1">
          Record, track, and monitor studio outflows such as rent, salaries, bills, and marketing costs.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center gap-4 border-l-4 border-l-rose-500">
          <div className="p-2.5 rounded-xl bg-rose-100 text-rose-600">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Expenses (This Month)</div>
            <div className="text-2xl font-bold mt-0.5">{formatINR(metrics.totalMonth)}</div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4 border-l-4 border-l-slate-400">
          <div className="p-2.5 rounded-xl bg-slate-100 text-slate-600">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Total logged expenses</div>
            <div className="text-2xl font-bold mt-0.5">{formatINR(metrics.totalAll)}</div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4 border-l-4 border-l-purple-500">
          <div className="p-2.5 rounded-xl bg-purple-100 text-purple-600">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Highest Category Spend</div>
            <div className="text-sm font-bold mt-0.5 truncate max-w-[180px]">{metrics.highestCatLabel}</div>
          </div>
        </Card>
      </div>

      {/* Filters & Actions Panel */}
      <Card className="p-4 flex flex-col md:flex-row gap-4 items-end">
        <div className="flex-1 space-y-1 w-full md:max-w-xs">
          <Label htmlFor="search-exp">Search Description</Label>
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              id="search-exp"
              placeholder="Search expenses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-10"
            />
          </div>
        </div>

        <div className="flex-1 space-y-1 w-full md:max-w-xs">
          <Label>Category</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {EXPENSE_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>{cat}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 space-y-1 w-full md:max-w-xs">
          <Label>Timeframe</Label>
          <Select value={timeFilter} onValueChange={setTimeFilter}>
            <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="current-month">This Month</SelectItem>
              <SelectItem value="last-3-months">Last 3 Months</SelectItem>
              <SelectItem value="all">All-Time Log</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          className="w-full md:w-auto h-10 px-6 cursor-pointer font-medium"
          style={{ background: "var(--gradient-vibes)" }}
          onClick={() => {
            setEditingExpense(null);
            resetForm();
            setExpenseDialogOpen(true);
          }}
        >
          <Plus className="w-4 h-4 mr-1.5" /> Record Expense
        </Button>
      </Card>

      {/* Expense Log Table */}
      <Card className="overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">Loading expenses...</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            No expense records matches your search filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Category</th>
                  <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Notes / Notes</th>
                  <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground text-right">Amount</th>
                  <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredExpenses.map((exp: any) => (
                  <tr key={exp.id} className="hover:bg-muted/10 transition-colors">
                    <td className="p-4 align-middle font-medium whitespace-nowrap">{exp.expense_date}</td>
                    <td className="p-4 align-middle">
                      <Badge className={`shadow-none font-semibold ${categoryBadges[exp.category] || ""}`}>
                        {exp.category}
                      </Badge>
                    </td>
                    <td className="p-4 align-middle text-muted-foreground max-w-sm truncate">
                      {exp.notes || "—"}
                    </td>
                    <td className="p-4 align-middle text-right font-bold text-foreground whitespace-nowrap">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="p-4 align-middle text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 hover:bg-muted cursor-pointer"
                          onClick={() => handleEditClick(exp)}
                          title="Edit"
                        >
                          <Pencil className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 hover:bg-destructive/10 text-destructive cursor-pointer"
                          onClick={() => {
                            if (confirm("Delete this expense record?")) {
                              deleteExpense.mutate(exp.id);
                            }
                          }}
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record / Edit Expense Dialog */}
      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingExpense ? "Edit Expense" : "Record Expense"}</DialogTitle>
            <DialogDescription>
              Log your outgoing studio expenses for accounting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
            <div className="space-y-1">
              <Label>Category</Label>
              <Select
                value={formData.category}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, category: v }))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-amt">Amount (₹)</Label>
              <Input
                id="exp-amt"
                type="number"
                value={formData.amount}
                onChange={(e) => setFormData((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="e.g. 15000"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-date">Expense Date</Label>
              <Input
                id="exp-date"
                type="date"
                value={formData.expense_date}
                onChange={(e) => setFormData((prev) => ({ ...prev, expense_date: e.target.value }))}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-notes">Notes / Notes</Label>
              <Textarea
                id="exp-notes"
                value={formData.notes}
                onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="e.g. Electricity bill for May, Rent of main hall..."
                rows={3}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setExpenseDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" style={{ background: "var(--gradient-vibes)" }} disabled={addExpense.isPending || updateExpense.isPending}>
                {addExpense.isPending || updateExpense.isPending ? "Saving..." : "Save Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
