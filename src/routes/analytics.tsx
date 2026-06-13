import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { QK } from "@/lib/queryKeys";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Sparkles,
  Users,
  TrendingUp,
  TrendingDown,
  Target,
  BarChart3,
  Calendar,
  DollarSign,
  PieChart,
} from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";

export const Route = createFileRoute("/analytics")({
  component: AnalyticsPage,
  head: () => ({ meta: [{ title: "Business & Marketing Analytics — VIBES STUDIO" }] }),
});

function AnalyticsPage() {
  // Fetch Students
  const { data: students = [], isLoading: loadingStudents } = useQuery({
    queryKey: QK.analyticsStudents,
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("*");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

  // Fetch Bills (Revenues)
  const { data: bills = [], isLoading: loadingBills } = useQuery({
    queryKey: QK.analyticsBills,
    queryFn: async () => {
      const { data, error } = await supabase.from("bills").select("*");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

  // Fetch Enquiries (Marketing Leads)
  const { data: enquiries = [], isLoading: loadingEnquiries } = useQuery({
    queryKey: QK.analyticsEnquiries,
    queryFn: async () => {
      const { data, error } = await supabase.from("enquiries").select("*");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

  // Fetch Expenses
  const { data: expenses = [], isLoading: loadingExpenses } = useQuery({
    queryKey: QK.analyticsExpenses,
    queryFn: async () => {
      const { data, error } = await supabase.from("expenses").select("*");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

  const isLoading = loadingStudents || loadingBills || loadingEnquiries || loadingExpenses;

  // 1. Compute rolling 12 months array (e.g. ["2025-07", ..., "2026-06"])
  const rollingMonths = useMemo(() => {
    const list: string[] = [];
    const d = new Date();
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const m = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      list.push(m);
    }
    return list;
  }, []);

  // 2. Student Joinings Analytics
  const joiningStats = useMemo(() => {
    const totalCount = students.length;
    
    // Group joinings by month
    const joinMap = new Map<string, number>();
    students.forEach((s: any) => {
      if (s.joining_date) {
        const ym = s.joining_date.slice(0, 7); // "YYYY-MM"
        joinMap.set(ym, (joinMap.get(ym) || 0) + 1);
      }
    });

    // Format 12-month data for chart
    const chartData = rollingMonths.map((m) => {
      const [year, month] = m.split("-");
      const dt = new Date(Number(year), Number(month) - 1, 1);
      const label = dt.toLocaleString("en-US", { month: "short", year: "2-digit" });
      return {
        month: m,
        label,
        count: joinMap.get(m) || 0,
      };
    });

    // Find best joining month
    let bestMonth = "—";
    let maxJoinings = 0;
    joinMap.forEach((count, ym) => {
      if (count > maxJoinings) {
        maxJoinings = count;
        bestMonth = ym;
      }
    });

    const bestMonthLabel = bestMonth !== "—" ? `${monthLabel(bestMonth)} (${maxJoinings} joined)` : "—";
    const averageJoinings = totalCount > 0 ? (totalCount / Math.max(1, joinMap.size)).toFixed(1) : "0";

    return { totalCount, chartData, bestMonthLabel, averageJoinings };
  }, [students, rollingMonths]);

  // 3. Revenue Analytics Computations
  const revenueStats = useMemo(() => {
    const totalRevenue = bills.reduce((s: number, b: any) => s + Number(b.amount), 0);

    // Group revenues by month
    const revMap = new Map<string, number>();
    bills.forEach((b: any) => {
      if (b.payment_date) {
        const ym = b.payment_date.slice(0, 7); // "YYYY-MM"
        revMap.set(ym, (revMap.get(ym) || 0) + Number(b.amount));
      }
    });

    // Format 12-month revenue chart data
    const chartData = rollingMonths.map((m) => {
      const [year, month] = m.split("-");
      const dt = new Date(Number(year), Number(month) - 1, 1);
      const label = dt.toLocaleString("en-US", { month: "short", year: "2-digit" });
      return {
        month: m,
        label,
        revenue: revMap.get(m) || 0,
      };
    });

    // Best revenue month
    let bestMonth = "—";
    let maxRevenue = 0;
    revMap.forEach((amount, ym) => {
      if (amount > maxRevenue) {
        maxRevenue = amount;
        bestMonth = ym;
      }
    });

    const bestMonthLabel = bestMonth !== "—" ? `${monthLabel(bestMonth)} (${formatINR(maxRevenue)})` : "—";
    const averageRevenue = revMap.size > 0 ? (totalRevenue / revMap.size) : 0;

    // Revenue by batch / dance style
    const batchRevMap = new Map<string, number>();
    bills.forEach((b: any) => {
      const s = students.find((x: any) => x.id === b.student_id);
      const batch = s?.batch || "General/Other";
      batchRevMap.set(batch, (batchRevMap.get(batch) || 0) + Number(b.amount));
    });

    const batchData = Array.from(batchRevMap, ([batch, revenue]) => ({
      batch,
      revenue,
    })).sort((a, b) => b.revenue - a.revenue);

    return { totalRevenue, chartData, bestMonthLabel, averageRevenue, batchData };
  }, [bills, students, rollingMonths]);

  // 4. Marketing & Leads Analytics
  const marketingStats = useMemo(() => {
    const totalLeads = enquiries.length;
    const convertedLeads = enquiries.filter((e: any) => e.status === "converted" || e.status === "active").length;
    const conversionRate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(1) : "0";

    const sources = ["WhatsApp", "Instagram", "Website", "Walk-in", "Other"] as const;

    // Group leads by source and status
    const sourceStats = sources.map((src) => {
      const srcLeads = enquiries.filter((e: any) => e.source === src);
      const total = srcLeads.length;
      const converted = srcLeads.filter((e: any) => e.status === "converted" || e.status === "active").length;
      const unconverted = total - converted;
      const rate = total > 0 ? ((converted / total) * 100) : 0;

      return {
        source: src,
        total,
        converted,
        unconverted,
        rate: rate.toFixed(1),
      };
    });

    // Stacked chart format
    const chartData = sourceStats.map((s) => ({
      source: s.source,
      "Converted Leads": s.converted,
      "Unconverted Leads": s.unconverted,
    }));

    // Find best converting channel
    let bestSource = "—";
    let highestRate = 0;
    sourceStats.forEach((s) => {
      const rateNum = Number(s.rate);
      if (s.total > 0 && rateNum > highestRate) {
        highestRate = rateNum;
        bestSource = s.source;
      }
    });

    const bestSourceLabel = bestSource !== "—" ? `${bestSource} (${highestRate}%)` : "—";

    return { totalLeads, convertedLeads, conversionRate, sourceStats, chartData, bestSourceLabel };
  }, [enquiries]);

  // 5. Profit & Margins Analytics Computations
  const profitStats = useMemo(() => {
    const totalRevenue = revenueStats.totalRevenue;
    const totalExpenses = expenses.reduce((sum: number, exp: any) => sum + Number(exp.amount), 0);
    const netProfit = totalRevenue - totalExpenses;
    const avgMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : "0";

    // Group expenses by month
    const expMap = new Map<string, number>();
    expenses.forEach((e: any) => {
      if (e.expense_date) {
        const ym = e.expense_date.slice(0, 7);
        expMap.set(ym, (expMap.get(ym) || 0) + Number(e.amount));
      }
    });

    // Group revenues by month
    const revMap = new Map<string, number>();
    bills.forEach((b: any) => {
      if (b.payment_date) {
        const ym = b.payment_date.slice(0, 7);
        revMap.set(ym, (revMap.get(ym) || 0) + Number(b.amount));
      }
    });

    // Format 12-month comparison data
    const chartData = rollingMonths.map((m) => {
      const [year, month] = m.split("-");
      const dt = new Date(Number(year), Number(month) - 1, 1);
      const label = dt.toLocaleString("en-US", { month: "short", year: "2-digit" });
      const revenue = revMap.get(m) || 0;
      const expense = expMap.get(m) || 0;
      const profit = revenue - expense;
      const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

      return {
        month: m,
        label,
        revenue,
        expense,
        profit,
        margin,
      };
    });

    // Expense breakdown by categories
    const catMap = new Map<string, number>();
    expenses.forEach((e: any) => {
      catMap.set(e.category, (catMap.get(e.category) || 0) + Number(e.amount));
    });

    const categoriesData = Array.from(catMap, ([category, amount]) => ({
      category,
      amount,
    })).sort((a, b) => b.amount - a.amount);

    // Find best net profit month
    let bestMonth = "—";
    let maxProfit = -Infinity;
    rollingMonths.forEach((m) => {
      const rev = revMap.get(m) || 0;
      const exp = expMap.get(m) || 0;
      const prof = rev - exp;
      if (prof > maxProfit && (rev > 0 || exp > 0)) {
        maxProfit = prof;
        bestMonth = m;
      }
    });

    const bestMonthLabel = bestMonth !== "—" ? `${monthLabel(bestMonth)} (${formatINR(maxProfit)})` : "—";

    return { totalExpenses, netProfit, avgMargin, chartData, categoriesData, bestMonthLabel };
  }, [bills, expenses, revenueStats.totalRevenue, rollingMonths]);

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading Analytics Dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <BarChart3 className="w-6 h-6 animate-pulse" /> Business & Marketing Analytics
        </h1>
        <p className="opacity-90 mt-1">
          Perform data analysis on student joinings, monthly revenue streams, and marketing funnel performance.
        </p>
      </div>

      <Tabs defaultValue="joinings" className="w-full">
        <TabsList className="grid w-full grid-cols-4 mb-6">
          <TabsTrigger value="joinings" className="flex items-center gap-1.5">
            <Users className="w-4 h-4" /> Student Joinings
          </TabsTrigger>
          <TabsTrigger value="revenue" className="flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4" /> Revenue Analytics
          </TabsTrigger>
          <TabsTrigger value="marketing" className="flex items-center gap-1.5">
            <Target className="w-4 h-4" /> Marketing & Leads
          </TabsTrigger>
          <TabsTrigger value="profit" className="flex items-center gap-1.5">
            <DollarSign className="w-4 h-4" /> Profit & Margins
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Student Joinings */}
        <TabsContent value="joinings" className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-orange-500">
              <div className="p-2.5 rounded-xl bg-orange-100 text-orange-600">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Total Registered</div>
                <div className="text-2xl font-bold mt-0.5">{joiningStats.totalCount}</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-vibe-pink" style={{ borderLeftColor: "var(--vibe-pink)" }}>
              <div className="p-2.5 rounded-xl bg-pink-100 text-pink-600">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Best Registration Month</div>
                <div className="text-sm font-bold mt-0.5">{joiningStats.bestMonthLabel}</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-vibe-purple" style={{ borderLeftColor: "var(--vibe-purple)" }}>
              <div className="p-2.5 rounded-xl bg-purple-100 text-purple-600">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Avg Joinings / Month</div>
                <div className="text-2xl font-bold mt-0.5">{joiningStats.averageJoinings}</div>
              </div>
            </Card>
          </div>

          {/* Joinings Bar Chart */}
          <Card className="p-5">
            <h2 className="font-semibold text-base mb-4 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-orange-500" /> New Student Registrations (Last 12 Months)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={joiningStats.chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" fontSize={11} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="oklch(0.7 0.2 45)" name="New Students" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 2: Revenue Analysis */}
        <TabsContent value="revenue" className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-emerald-500">
              <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-600">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Lifetime Collections</div>
                <div className="text-2xl font-bold mt-0.5">{formatINR(revenueStats.totalRevenue)}</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-vibe-orange" style={{ borderLeftColor: "var(--vibe-orange)" }}>
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-600">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Best Earning Month</div>
                <div className="text-sm font-bold mt-0.5">{revenueStats.bestMonthLabel}</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-blue-500">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-600">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Avg Revenue / Month</div>
                <div className="text-2xl font-bold mt-0.5">{formatINR(revenueStats.averageRevenue)}</div>
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Revenue Trend Line Chart */}
            <Card className="p-5 lg:col-span-7">
              <h2 className="font-semibold text-base mb-4 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> Monthly Revenue Trend
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={revenueStats.chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="label" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v: any) => formatINR(Number(v))} />
                    <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                    <Line type="monotone" dataKey="revenue" stroke="oklch(0.55 0.22 290)" strokeWidth={2.5} activeDot={{ r: 6 }} name="Revenue" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Revenue By Batch / Style */}
            <Card className="p-5 lg:col-span-5">
              <h2 className="font-semibold text-base mb-3 flex items-center gap-1.5">
                <PieChart className="w-4 h-4 text-purple-500" /> Popular Styles / Batch Revenues
              </h2>
              <div className="space-y-4 max-h-[260px] overflow-y-auto pr-1">
                {revenueStats.batchData.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">No batch revenues logged yet.</div>
                ) : (
                  revenueStats.batchData.map((item, idx) => (
                    <div key={item.batch} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold truncate max-w-[180px]">{item.batch}</span>
                        <span className="font-medium text-muted-foreground">{formatINR(item.revenue)}</span>
                      </div>
                      <div className="w-full bg-muted h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(item.revenue / (revenueStats.totalRevenue || 1)) * 100}%`,
                            background: idx === 0 ? "var(--vibe-orange)" : idx === 1 ? "var(--vibe-pink)" : "var(--vibe-purple)"
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: Marketing & Leads */}
        <TabsContent value="marketing" className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-blue-500">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-600">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Total Leads Logged</div>
                <div className="text-2xl font-bold mt-0.5">{marketingStats.totalLeads}</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-emerald-500">
              <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-600">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Leads Converted</div>
                <div className="text-2xl font-bold mt-0.5">
                  {marketingStats.convertedLeads} <span className="text-xs text-muted-foreground font-normal">({marketingStats.conversionRate}%)</span>
                </div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-amber-500">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-600">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Best Converting Source</div>
                <div className="text-sm font-bold mt-0.5">{marketingStats.bestSourceLabel}</div>
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Leads By Source stacked chart */}
            <Card className="p-5 lg:col-span-7">
              <h2 className="font-semibold text-base mb-4 flex items-center gap-1.5">
                <Target className="w-4 h-4 text-blue-500" /> Lead Volume & Conversion by Source
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={marketingStats.chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="source" fontSize={11} />
                    <YAxis fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Converted Leads" stackId="a" fill="#10b981" />
                    <Bar dataKey="Unconverted Leads" stackId="a" fill="#cbd5e1" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Channels performance table */}
            <Card className="p-5 lg:col-span-5 flex flex-col justify-between">
              <div>
                <h2 className="font-semibold text-base mb-3 flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-emerald-500" /> Channel Conversion Rates
                </h2>
                <div className="border rounded-lg overflow-hidden text-xs">
                  <div className="grid grid-cols-4 bg-muted p-2 font-bold text-muted-foreground border-b uppercase tracking-wider text-[10px]">
                    <span>Source</span>
                    <span className="text-center">Total</span>
                    <span className="text-center">Conv</span>
                    <span className="text-right">Rate %</span>
                  </div>
                  <div className="divide-y">
                    {marketingStats.sourceStats.map((item) => (
                      <div key={item.source} className="grid grid-cols-4 p-2 items-center">
                        <span className="font-semibold">{item.source}</span>
                        <span className="text-center">{item.total}</span>
                        <span className="text-center text-emerald-600 font-medium">{item.converted}</span>
                        <span className="text-right font-bold">{item.rate}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground pt-3 mt-3 border-t">
                Conversion status counts leads created inside Enquiries that were subsequently registered as Students via the "Convert" button.
              </p>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 4: Profit & Margins */}
        <TabsContent value="profit" className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-emerald-500">
              <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-600">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Net Profit (Overall)</div>
                <div className={`text-2xl font-bold mt-0.5 ${profitStats.netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {formatINR(profitStats.netProfit)}
                </div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-blue-500">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-600">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Average Profit Margin</div>
                <div className="text-2xl font-bold mt-0.5">{profitStats.avgMargin}%</div>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-4 border-l-4 border-l-rose-500">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-600">
                <TrendingDown className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Total logged outflows</div>
                <div className="text-2xl font-bold mt-0.5">{formatINR(profitStats.totalExpenses)}</div>
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Revenue vs Expenses side-by-side Chart */}
            <Card className="p-5 lg:col-span-7">
              <h2 className="font-semibold text-base mb-4 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-primary" /> Monthly Revenue vs. Expenses
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={profitStats.chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v: any) => formatINR(Number(v))} />
                    <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="revenue" fill="#10b981" name="Revenue" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" fill="#f43f5e" name="Expenses" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Expense Breakdown Allocation */}
            <Card className="p-5 lg:col-span-5">
              <h2 className="font-semibold text-base mb-3 flex items-center gap-1.5">
                <PieChart className="w-4 h-4 text-purple-500" /> Expense Allocation Breakdown
              </h2>
              <div className="space-y-4 max-h-[260px] overflow-y-auto pr-1">
                {profitStats.categoriesData.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">No expense logs recorded yet.</div>
                ) : (
                  profitStats.categoriesData.map((item, idx) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold truncate max-w-[180px]">{item.category}</span>
                        <span className="font-medium text-muted-foreground">{formatINR(item.amount)}</span>
                      </div>
                      <div className="w-full bg-muted h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(item.amount / (profitStats.totalExpenses || 1)) * 100}%`,
                            background: idx === 0 ? "#2563eb" : idx === 1 ? "#9333ea" : idx === 2 ? "#db2777" : idx === 3 ? "#d97706" : "#64748b"
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Profit Margin Trend line chart */}
          <Card className="p-5">
            <h2 className="font-semibold text-base mb-4 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" /> Profit Margin & Net Profit Trend
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={profitStats.chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="label" fontSize={11} />
                  <YAxis yAxisId="left" fontSize={11} name="Net Profit" tickFormatter={(v: any) => formatINR(Number(v))} />
                  <YAxis yAxisId="right" orientation="right" fontSize={11} name="Margin" tickFormatter={(v: any) => `${v}%`} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line yAxisId="left" type="monotone" dataKey="profit" stroke="oklch(0.55 0.22 290)" strokeWidth={2.5} name="Net Profit (₹)" />
                  <Line yAxisId="right" type="monotone" dataKey="margin" stroke="#10b981" strokeWidth={2.5} name="Profit Margin (%)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
