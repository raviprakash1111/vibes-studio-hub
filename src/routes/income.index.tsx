import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { Download, FileText } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { downloadIncomeCSV, downloadIncomePDF } from "@/lib/pdf";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/income/")({
  component: Income,
  head: () => ({ meta: [{ title: "Income — VIBES STUDIO" }] }),
});

function Income() {
  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("amount,payment_date,payment_mode,bill_month")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const { data: expenses = [], isLoading: isLoadingExp } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data } = await supabase
        .from("expenses")
        .select("amount,expense_date,payment_mode");
      return data ?? [];
    },
  });

  const now = new Date();
  const currentYear = now.getFullYear();
  const cm = `${currentYear}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [year, setYear] = useState<string>(String(currentYear));
  const [mode, setMode] = useState<string>("all");
  const [view, setView] = useState<"chart" | "table">("chart");

  const yearOptions = useMemo(() => {
    const set = new Set<string>([String(currentYear)]);
    (bills as any[]).forEach((b) => {
      const y = (b.payment_date || "").slice(0, 4);
      if (y) set.add(y);
    });
    return Array.from(set).sort().reverse();
  }, [bills, currentYear]);

  const modeOptions = useMemo(() => {
    const set = new Set<string>();
    (bills as any[]).forEach((b) => b.payment_mode && set.add(b.payment_mode));
    (expenses as any[]).forEach((e) => e.payment_mode && set.add(e.payment_mode));
    return Array.from(set).sort();
  }, [bills, expenses]);

  const filteredBills = useMemo(
    () => (bills as any[]).filter((b) => mode === "all" || b.payment_mode === mode),
    [bills, mode]
  );

  const { monthly, byMode, yearTotal, billCount, avgPerMonth } = useMemo(() => {
    // 12 months of the selected year
    const months: { month: string; total: number; label: string }[] = [];
    for (let i = 0; i < 12; i++) {
      const dt = new Date(Number(year), i, 1);
      const m = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      months.push({ month: m, total: 0, label: dt.toLocaleString("en-US", { month: "short" }) });
    }
    const modeMap = new Map<string, number>();
    let yt = 0;
    let count = 0;
    for (const b of filteredBills) {
      const pd: string = b.payment_date || "";
      if (!pd.startsWith(year)) continue;
      const slot = months.find((x) => x.month === pd.slice(0, 7));
      if (slot) slot.total += Number(b.amount);
      yt += Number(b.amount);
      count += 1;
      modeMap.set(b.payment_mode, (modeMap.get(b.payment_mode) || 0) + Number(b.amount));
    }
    const activeMonths = months.filter((m) => m.total > 0).length || 1;
    return {
      monthly: months,
      byMode: Array.from(modeMap, ([mode, total]) => ({ mode, total })).sort((a, b) => b.total - a.total),
      yearTotal: yt,
      billCount: count,
      avgPerMonth: yt / activeMonths,
    };
  }, [filteredBills, year]);

  const monthTotal = monthly.find((m) => m.month === cm)?.total ?? 0;
  const isCurrentYear = year === String(currentYear);

  const { monthExpense, yearExpense } = useMemo(() => {
    let mx = 0, yx = 0;
    for (const e of expenses as any[]) {
      if (mode !== "all" && e.payment_mode !== mode) continue;
      const d: string = e.expense_date || "";
      if (!d.startsWith(year)) continue;
      const amt = Number(e.amount) || 0;
      yx += amt;
      if (d.slice(0, 7) === cm) mx += amt;
    }
    return { monthExpense: mx, yearExpense: yx };
  }, [expenses, year, mode, cm]);

  const monthNet = monthTotal - monthExpense;
  const yearNet = yearTotal - yearExpense;
  const netLoading = isLoading || isLoadingExp;

  const monthlyNet = useMemo(() => {
    const exMap = new Map<string, number>();
    for (const e of expenses as any[]) {
      if (mode !== "all" && e.payment_mode !== mode) continue;
      const d: string = e.expense_date || "";
      if (!d.startsWith(year)) continue;
      const k = d.slice(0, 7);
      exMap.set(k, (exMap.get(k) || 0) + (Number(e.amount) || 0));
    }
    return monthly.map((m) => {
      const exp = exMap.get(m.month) || 0;
      return { ...m, expense: exp, net: m.total - exp };
    });
  }, [monthly, expenses, year, mode]);

  const exportCSV = () =>
    downloadIncomeCSV(
      monthly.map((m) => ({ month: m.month, total: m.total })),
      byMode,
      yearTotal
    );
  const exportPDF = () =>
    downloadIncomePDF(
      monthly.map((m) => ({ month: m.month, total: m.total })),
      byMode,
      yearTotal
    );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl md:text-2xl font-bold">Income</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="h-10" onClick={exportCSV}>
            <Download className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">CSV</span>
          </Button>
          <Button size="sm" className="h-10" onClick={exportPDF} style={{ background: "var(--gradient-vibes)" }}>
            <FileText className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-xs text-muted-foreground mb-1">Year</div>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="h-11 text-base"><SelectValue /></SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Mode</div>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger className="h-11 text-base"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All modes</SelectItem>
              {modeOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <Card className="p-4 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-3 w-32" />
        </Card>
      ) : yearTotal === 0 && !isCurrentYear ? (
        <Card className="p-6 text-center">
          <div className="text-sm font-medium">No income in {year}</div>
          <div className="text-xs text-muted-foreground mt-1">Try a different year or add a bill.</div>
        </Card>
      ) : (
      <Card
        className="p-4 text-white border-0"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <div className="text-xs opacity-90">
          {isCurrentYear ? `This Month · ${monthLabel(cm)}` : `Year Total · ${year}`}
        </div>
        <div className="text-3xl font-bold mt-1 tracking-tight">
          {formatINR(isCurrentYear ? monthTotal : yearTotal)}
        </div>
        {isCurrentYear && (
          <div className="text-xs opacity-90 mt-2">
            Year {year}: <span className="font-semibold">{formatINR(yearTotal)}</span>
          </div>
        )}
      </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3">
          <div className="text-[11px] text-muted-foreground uppercase tracking-wide">Bills</div>
          <div className="text-xl font-bold mt-1">{billCount}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] text-muted-foreground uppercase tracking-wide">Avg / Month</div>
          <div className="text-xl font-bold mt-1">{formatINR(avgPerMonth)}</div>
        </Card>
      </div>
      )}

      {netLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <NetCard
          label={`Net This Month · ${monthLabel(cm)}`}
          income={monthTotal}
          expense={monthExpense}
          net={monthNet}
          dimmed={!isCurrentYear}
        />
        <NetCard
          label={`Net Year · ${year}`}
          income={yearTotal}
          expense={yearExpense}
          net={yearNet}
        />
      </div>
      )}

      <Card className="p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="font-semibold text-sm sm:text-base">Monthly Net — {year}</h2>
          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setView("chart")}
              className={cn("px-2.5 py-1 rounded", view === "chart" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              Chart
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              className={cn("px-2.5 py-1 rounded", view === "table" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              Table
            </button>
          </div>
        </div>
        {netLoading ? (
          <Skeleton className="h-56 sm:h-64 w-full" />
        ) : yearTotal === 0 && yearExpense === 0 ? (
          <div className="h-56 sm:h-64 flex flex-col items-center justify-center text-center px-4">
            <div className="text-sm font-medium">No data for {year}</div>
            <div className="text-xs text-muted-foreground mt-1">Bills and expenses for this year will appear here.</div>
          </div>
        ) : view === "chart" ? (
        <div className="h-56 sm:h-64 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" fontSize={11} interval={0} tickMargin={4} />
              <YAxis fontSize={11} width={44} tickFormatter={(v) => v >= 1000 ? `${Math.round(v/1000)}k` : v} />
              <Tooltip formatter={(v: any) => formatINR(Number(v))} />
              <Bar dataKey="total" fill="#ff6b35" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        ) : (
          <div className="overflow-x-auto -mx-3 sm:-mx-4">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground uppercase tracking-wide">
                <tr className="border-b">
                  <th className="text-left font-medium px-3 sm:px-4 py-2">Month</th>
                  <th className="text-right font-medium px-3 sm:px-4 py-2">Income</th>
                  <th className="text-right font-medium px-3 sm:px-4 py-2">Expenses</th>
                  <th className="text-right font-medium px-3 sm:px-4 py-2">Net</th>
                </tr>
              </thead>
              <tbody>
                {monthlyNet.map((m) => (
                  <tr key={m.month} className="border-b last:border-b-0">
                    <td className="px-3 sm:px-4 py-2 font-medium">{m.label}</td>
                    <td className="px-3 sm:px-4 py-2 text-right tabular-nums">{formatINR(m.total)}</td>
                    <td className="px-3 sm:px-4 py-2 text-right tabular-nums">{formatINR(m.expense)}</td>
                    <td className={cn(
                      "px-3 sm:px-4 py-2 text-right tabular-nums font-semibold",
                      m.net > 0 ? "text-emerald-600" : m.net < 0 ? "text-rose-600" : ""
                    )}>{formatINR(m.net)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-muted/40 font-semibold">
                  <td className="px-3 sm:px-4 py-2">Total</td>
                  <td className="px-3 sm:px-4 py-2 text-right tabular-nums">{formatINR(yearTotal)}</td>
                  <td className="px-3 sm:px-4 py-2 text-right tabular-nums">{formatINR(yearExpense)}</td>
                  <td className={cn(
                    "px-3 sm:px-4 py-2 text-right tabular-nums",
                    yearNet > 0 ? "text-emerald-600" : yearNet < 0 ? "text-rose-600" : ""
                  )}>{formatINR(yearNet)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-3 sm:p-4">
        <h2 className="font-semibold mb-2 text-sm sm:text-base">By Payment Mode ({year})</h2>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : byMode.length === 0 ? (
          <div className="py-8 text-center">
            <div className="text-sm font-medium">No payments yet</div>
            <div className="text-xs text-muted-foreground mt-1">Payment mode breakdown will appear here.</div>
          </div>
        ) : (
          <div className="divide-y">
            {byMode.map((m) => (
              <div key={m.mode} className="py-3 flex justify-between items-center">
                <span className="text-sm">{m.mode}</span>
                <span className="font-semibold text-sm">{formatINR(m.total)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function NetCard({
  label, income, expense, net, dimmed,
}: { label: string; income: number; expense: number; net: number; dimmed?: boolean }) {
  const positive = net >= 0;
  return (
    <Card className={`p-4 ${dimmed ? "opacity-70" : ""}`}>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${positive ? "text-emerald-600" : "text-rose-600"}`}>
        {formatINR(net)}
      </div>
      <div className="text-xs text-muted-foreground mt-2 flex justify-between gap-2">
        <span>Income <span className="font-medium text-foreground">{formatINR(income)}</span></span>
        <span>Expenses <span className="font-medium text-foreground">{formatINR(expense)}</span></span>
      </div>
    </Card>
  );
}