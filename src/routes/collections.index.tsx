import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Wallet, TrendingUp, AlertCircle } from "lucide-react";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";
import { monthsBetween } from "@/lib/dues";

export const Route = createFileRoute("/collections/")({
  component: Collections,
  head: () => ({ meta: [{ title: "Collection Status — VIBES STUDIO" }] }),
});

function Collections() {
  const now = new Date();
  const [year, setYear] = useState<string>(String(now.getFullYear()));

  const { data: students = [], isLoading: ls } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data } = await supabase.from("students").select("*").order("name");
      return data ?? [];
    },
  });

  const { data: bills = [], isLoading: lb } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("student_id, bill_month, amount");
      return data ?? [];
    },
  });
  const isLoading = ls || lb;

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    set.add(String(now.getFullYear()));
    (students as any[]).forEach((s) => {
      if (s.joining_date) set.add(s.joining_date.slice(0, 4));
    });
    (bills as any[]).forEach((b) => {
      if (b.bill_month) set.add(b.bill_month.slice(0, 4));
    });
    return Array.from(set).sort().reverse();
  }, [students, bills]);

  // For each month in the selected year (up to current month if current year),
  // compute expected (sum of monthly_fee for active-in-month students) and collected.
  const rows = useMemo(() => {
    const cur = currentMonth();
    const isCurrentYear = year === String(now.getFullYear());
    const lastMonth = isCurrentYear ? cur.slice(5, 7) : "12";
    const months: string[] = [];
    for (let m = 1; m <= Number(lastMonth); m++) {
      months.push(`${year}-${String(m).padStart(2, "0")}`);
    }

    // pre-compute last bill month per stopped student
    const lastBillByStudent = new Map<string, string>();
    for (const b of bills as any[]) {
      const cur2 = lastBillByStudent.get(b.student_id);
      if (!cur2 || b.bill_month > cur2) lastBillByStudent.set(b.student_id, b.bill_month);
    }

    return months.map((ym) => {
      let expected = 0;
      let studentCount = 0;
      for (const s of students as any[]) {
        const fee = Number(s.monthly_fee) || 0;
        if (!fee) continue;
        const joined = (s.joining_date || "").slice(0, 7);
        if (!joined || joined > ym) continue;
        if (s.status !== "continuing") {
          const last = lastBillByStudent.get(s.id);
          if (!last || last < ym) continue;
        }
        expected += fee;
        studentCount += 1;
      }
      let collected = 0;
      let payerCount = 0;
      const payerSet = new Set<string>();
      for (const b of bills as any[]) {
        if (b.bill_month === ym) {
          collected += Number(b.amount) || 0;
          payerSet.add(b.student_id);
        }
      }
      payerCount = payerSet.size;
      const outstanding = Math.max(0, expected - collected);
      const rate = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;
      return { month: ym, expected, collected, outstanding, rate, studentCount, payerCount };
    }).reverse();
  }, [year, students, bills]);

  const totals = useMemo(() => {
    const expected = rows.reduce((s, r) => s + r.expected, 0);
    const collected = rows.reduce((s, r) => s + r.collected, 0);
    const outstanding = Math.max(0, expected - collected);
    const rate = expected > 0 ? Math.round((collected / expected) * 100) : 0;
    return { expected, collected, outstanding, rate };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
          <Wallet className="w-6 h-6 text-primary" /> Collection Status
        </h1>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="h-11 w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {yearOptions.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <SummaryCard label="Expected" value={formatINR(totals.expected)} loading={isLoading} />
        <SummaryCard label="Collected" value={formatINR(totals.collected)} loading={isLoading} accent="emerald" />
        <SummaryCard label="Outstanding" value={formatINR(totals.outstanding)} loading={isLoading} accent="rose" />
        <SummaryCard label="Collection Rate" value={`${totals.rate}%`} loading={isLoading} accent="primary" />
      </div>

      <Card className="p-4 md:p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Monthly Breakdown
          </h2>
          <span className="text-xs text-muted-foreground">{rows.length} month{rows.length === 1 ? "" : "s"}</span>
        </div>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm flex flex-col items-center gap-2">
            <AlertCircle className="w-8 h-8 opacity-50" />
            No data for {year}.
          </div>
        ) : (
          <div className="divide-y">
            {rows.map((r) => (
              <div key={r.month} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-medium">{monthLabel(r.month)}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.payerCount}/{r.studentCount} paid
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end text-sm">
                    <Badge variant="outline" className="font-mono">{formatINR(r.collected)}</Badge>
                    <span className="text-muted-foreground">/</span>
                    <span className="font-mono text-muted-foreground">{formatINR(r.expected)}</span>
                    {r.outstanding > 0 ? (
                      <Badge variant="destructive">Due {formatINR(r.outstanding)}</Badge>
                    ) : r.expected > 0 ? (
                      <Badge className="bg-emerald-600 hover:bg-emerald-600">Cleared</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Progress value={r.rate} className="h-2 flex-1" />
                  <span className="text-xs font-medium tabular-nums w-10 text-right">{r.rate}%</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function SummaryCard({
  label, value, loading, accent,
}: { label: string; value: string; loading?: boolean; accent?: "emerald" | "rose" | "primary" }) {
  const color =
    accent === "emerald" ? "text-emerald-600"
    : accent === "rose" ? "text-rose-600"
    : accent === "primary" ? "text-primary"
    : "";
  return (
    <Card className="p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      {loading ? (
        <Skeleton className="h-7 w-24 mt-1" />
      ) : (
        <div className={`text-lg md:text-xl font-bold mt-1 ${color}`}>{value}</div>
      )}
    </Card>
  );
}