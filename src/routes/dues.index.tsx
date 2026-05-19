import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Plus, Search } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { computeDues } from "@/lib/dues";

export const Route = createFileRoute("/dues/")({
  component: Dues,
  head: () => ({ meta: [{ title: "Overdue / Dues — VIBES STUDIO" }] }),
});

function Dues() {
  const [q, setQ] = useState("");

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
      .sort((a, b) => b.unpaidAmount - a.unpaidAmount);
  }, [students, bills, q]);

  const totalDue = rows.reduce((s, r) => s + r.unpaidAmount, 0);
  const totalUnpaidMonths = rows.reduce((s, r) => s + r.unpaidCount, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <AlertCircle className="w-6 h-6 text-destructive" /> Overdue / Dues
        </h1>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Students with dues</div>
          <div className="text-2xl font-bold mt-1">{rows.length}</div>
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

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">🎉 No outstanding dues.</div>
        ) : (
          <div className="divide-y">
            {rows.map((r) => {
              const unpaid = r.months.filter((m) => !m.paid).map((m) => m.month);
              return (
                <div key={r.student.id} className="p-4 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <Link
                      to="/students/$id"
                      params={{ id: r.student.id }}
                      className="font-medium hover:underline"
                    >
                      {r.student.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.student.batch || "—"} · Fee {formatINR(Number(r.student.monthly_fee))}/mo
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {unpaid.slice(0, 6).map((m) => (
                        <Badge key={m} variant="outline" className="text-rose-700 border-rose-300 bg-rose-50">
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
