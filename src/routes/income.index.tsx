import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { Download, FileText } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { downloadIncomeCSV, downloadIncomePDF } from "@/lib/pdf";

export const Route = createFileRoute("/income/")({
  component: Income,
  head: () => ({ meta: [{ title: "Income — VIBES STUDIO" }] }),
});

function Income() {
  const { data: bills = [] } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("amount,payment_date,payment_mode,bill_month")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const year = new Date().getFullYear();

  const { monthly, byMode, yearTotal } = useMemo(() => {
    // Last 12 months (rolling)
    const months: { month: string; total: number; label: string }[] = [];
    const d = new Date();
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const m = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      months.push({ month: m, total: 0, label: dt.toLocaleString("en-US", { month: "short" }) });
    }
    const modeMap = new Map<string, number>();
    let yt = 0;
    for (const b of bills as any[]) {
      const ym = (b.payment_date || "").slice(0, 7);
      const slot = months.find((x) => x.month === ym);
      if (slot) slot.total += Number(b.amount);
      if ((b.payment_date || "").startsWith(String(year))) {
        yt += Number(b.amount);
        modeMap.set(b.payment_mode, (modeMap.get(b.payment_mode) || 0) + Number(b.amount));
      }
    }
    return {
      monthly: months,
      byMode: Array.from(modeMap, ([mode, total]) => ({ mode, total })).sort((a, b) => b.total - a.total),
      yearTotal: yt,
    };
  }, [bills, year]);

  const cm = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const monthTotal = monthly.find((m) => m.month === cm)?.total ?? 0;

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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Income</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-1" /> CSV
          </Button>
          <Button onClick={exportPDF} style={{ background: "var(--gradient-vibes)" }}>
            <FileText className="w-4 h-4 mr-1" /> PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">This Month ({monthLabel(cm)})</div>
          <div className="text-2xl font-bold mt-2">{formatINR(monthTotal)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Year ({year})</div>
          <div className="text-2xl font-bold mt-2">{formatINR(yearTotal)}</div>
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-semibold mb-3">Last 12 Months</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip formatter={(v: any) => formatINR(Number(v))} />
              <Bar dataKey="total" fill="#ff6b35" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-3">By Payment Mode ({year})</h2>
        {byMode.length === 0 ? (
          <div className="text-sm text-muted-foreground py-6 text-center">No payments this year.</div>
        ) : (
          <div className="divide-y">
            {byMode.map((m) => (
              <div key={m.mode} className="py-3 flex justify-between">
                <span>{m.mode}</span>
                <span className="font-semibold">{formatINR(m.total)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}