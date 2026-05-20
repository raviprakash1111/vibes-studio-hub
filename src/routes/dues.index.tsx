import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { AlertCircle, Bell, Plus, Search } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { computeDues } from "@/lib/dues";

export const Route = createFileRoute("/dues/")({
  component: Dues,
  head: () => ({ meta: [{ title: "Overdue / Dues — VIBES STUDIO" }] }),
});

function Dues() {
  const [q, setQ] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [sortBy, setSortBy] = useState("amount_desc");

  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("*")
        .order("name");
      return data ?? [];
    },
  });

  const { data: bills = [] } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("student_id, bill_month, amount, payment_date, payment_mode")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const rows = useMemo(() => {
    return (students as any[])
      .map((s) => {
        const sb = (bills as any[]).filter((b) => b.student_id === s.id);
        const d = computeDues(s, sb);
        return { student: s, ...d };
      })
      .filter((r) => r.unpaidCount > 0)
      .filter((r) => {
        if (!q) return true;
        const hay = [r.student.name, r.student.batch, r.student.phone]
          .filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q.toLowerCase());
      })
      .filter((r) => batchFilter === "all" || (r.student.batch || "") === batchFilter)
      .filter((r) =>
        monthFilter === "all"
          ? true
          : r.months.some((m) => !m.paid && m.month === monthFilter)
      );
  }, [students, bills, q, batchFilter, monthFilter]);

  const sortedRows = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      switch (sortBy) {
        case "amount_asc": return a.unpaidAmount - b.unpaidAmount;
        case "amount_desc": return b.unpaidAmount - a.unpaidAmount;
        case "name_asc": return (a.student.name || "").localeCompare(b.student.name || "");
        case "name_desc": return (b.student.name || "").localeCompare(a.student.name || "");
        case "months_desc": return b.unpaidCount - a.unpaidCount;
        case "months_asc": return a.unpaidCount - b.unpaidCount;
        case "batch": return (a.student.batch || "").localeCompare(b.student.batch || "");
        default: return 0;
      }
    });
    // If a month is selected, surface those overdue for it at the very top.
    if (monthFilter !== "all") {
      arr.sort((a, b) => {
        const ao = a.months.some((m) => !m.paid && m.month === monthFilter) ? 0 : 1;
        const bo = b.months.some((m) => !m.paid && m.month === monthFilter) ? 0 : 1;
        return ao - bo;
      });
    }
    return arr;
  }, [rows, sortBy, monthFilter]);

  const batchOptions = useMemo(() => {
    const set = new Set<string>();
    (students as any[]).forEach((s) => s.batch && set.add(s.batch));
    return Array.from(set).sort();
  }, [students]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    (students as any[]).forEach((s) => {
      const sb = (bills as any[]).filter((b) => b.student_id === s.id);
      const d = computeDues(s, sb);
      d.months.forEach((m) => { if (!m.paid) set.add(m.month); });
    });
    return Array.from(set).sort().reverse();
  }, [students, bills]);

  const overdueForMonth = useMemo(() => {
    if (monthFilter === "all") return [];
    return sortedRows.filter((r) =>
      r.months.some((m) => !m.paid && m.month === monthFilter)
    );
  }, [sortedRows, monthFilter]);

  const totalDue = sortedRows.reduce((s, r) => s + r.unpaidAmount, 0);
  const totalUnpaidMonths = sortedRows.reduce((s, r) => s + r.unpaidCount, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <AlertCircle className="w-6 h-6 text-destructive" /> Overdue / Dues
        </h1>
      </div>

      {monthFilter !== "all" && overdueForMonth.length > 0 && (
        <Card className="p-4 border-destructive/40 bg-destructive/5">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-destructive">
                {overdueForMonth.length} student{overdueForMonth.length === 1 ? "" : "s"} overdue for {monthLabel(monthFilter)}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Listed at the top below. Click "Bill" to record their payment.
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {overdueForMonth.slice(0, 8).map((r) => (
                  <Badge key={r.student.id} variant="outline" className="border-destructive/40 text-destructive">
                    {r.student.name}
                  </Badge>
                ))}
                {overdueForMonth.length > 8 && (
                  <Badge variant="outline">+{overdueForMonth.length - 8} more</Badge>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Students with dues</div>
          <div className="text-2xl font-bold mt-1">{sortedRows.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Unpaid months</div>
          <div className="text-2xl font-bold mt-1">{totalUnpaidMonths}</div>
        </Card>
        <Card className="p-4 col-span-2 md:col-span-1">
          <div className="text-xs text-muted-foreground">Total amount due</div>
          <div className="text-2xl font-bold mt-1 text-destructive">{formatINR(totalDue)}</div>
        </Card>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search students…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        <Select value={batchFilter} onValueChange={setBatchFilter}>
          <SelectTrigger><SelectValue placeholder="Batch" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All batches</SelectItem>
            {batchOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={monthFilter} onValueChange={setMonthFilter}>
          <SelectTrigger><SelectValue placeholder="Unpaid month" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any unpaid month</SelectItem>
            {monthOptions.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="amount_desc">Amount due high→low</SelectItem>
            <SelectItem value="amount_asc">Amount due low→high</SelectItem>
            <SelectItem value="months_desc">Most months due</SelectItem>
            <SelectItem value="months_asc">Fewest months due</SelectItem>
            <SelectItem value="name_asc">Student A→Z</SelectItem>
            <SelectItem value="name_desc">Student Z→A</SelectItem>
            <SelectItem value="batch">Batch</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {sortedRows.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">🎉 No outstanding dues.</div>
        ) : (
          <div className="divide-y">
            {sortedRows.map((r) => {
              const unpaid = r.months.filter((m) => !m.paid).map((m) => m.month);
              const flagged = monthFilter !== "all" && unpaid.includes(monthFilter);
              return (
                <div
                  key={r.student.id}
                  className={`p-4 flex items-center justify-between gap-3 flex-wrap ${
                    flagged ? "bg-destructive/5" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        to="/students/$id"
                        params={{ id: r.student.id }}
                        className="font-medium hover:underline"
                      >
                        {r.student.name}
                      </Link>
                      {flagged && (
                        <Badge className="bg-destructive text-destructive-foreground">Overdue</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.student.batch || "—"} · Fee {formatINR(Number(r.student.monthly_fee))}/mo
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {unpaid.slice(0, 6).map((m) => (
                        <Badge
                          key={m}
                          variant="outline"
                          className={
                            m === monthFilter
                              ? "text-white bg-destructive border-destructive"
                              : "text-rose-700 border-rose-300 bg-rose-50"
                          }
                        >
                          {monthLabel(m)}
                        </Badge>
                      ))}
                      {unpaid.length > 6 && (
                        <Badge variant="outline">+{unpaid.length - 6} more</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-xs text-muted-foreground">{r.unpaidCount} mo due</div>
                      <div className="font-bold text-destructive">{formatINR(r.unpaidAmount)}</div>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      style={{ background: "var(--gradient-vibes)" }}
                    >
                      <Link to="/bills/new" search={{ student: r.student.id }}>
                        <Plus className="w-4 h-4 mr-1" /> Bill
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
