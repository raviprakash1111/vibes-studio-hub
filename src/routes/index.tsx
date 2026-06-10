import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users, UserCheck, Calendar, TrendingUp, Plus, Receipt, TrendingDown, Wallet } from "lucide-react";
import { formatINR, currentMonth, monthLabel } from "@/lib/format";

export const Route = createFileRoute("/")({
  component: Dashboard,
});

function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [studentsRes, billsRes, expensesRes] = await Promise.all([
        supabase.from("students").select("id,status"),
        supabase.from("bills").select("amount,payment_date,bill_month,student_id,id,payment_mode,created_at,students(name)").order("created_at", { ascending: false }),
        supabase.from("expenses").select("amount,expense_date,category,payment_mode"),
      ]);
      const students = studentsRes.data ?? [];
      const bills = billsRes.data ?? [];
      const expenses = expensesRes.data ?? [];
      const cm = currentMonth();
      const cy = new Date().getFullYear();
      const monthIncome = bills
        .filter((b: any) => b.payment_date?.startsWith(cm))
        .reduce((s: number, b: any) => s + Number(b.amount), 0);
      const yearIncome = bills
        .filter((b: any) => b.payment_date?.startsWith(String(cy)))
        .reduce((s: number, b: any) => s + Number(b.amount), 0);
      const monthExpense = expenses
        .filter((e: any) => e.expense_date?.startsWith(cm))
        .reduce((s: number, e: any) => s + Number(e.amount), 0);
      const yearExpense = expenses
        .filter((e: any) => e.expense_date?.startsWith(String(cy)))
        .reduce((s: number, e: any) => s + Number(e.amount), 0);
      return {
        total: students.length,
        active: students.filter((s: any) => s.status === "continuing").length,
        monthIncome,
        yearIncome,
        monthExpense,
        yearExpense,
        monthNet: monthIncome - monthExpense,
        yearNet: yearIncome - yearExpense,
        recent: bills.slice(0, 5),
      };
    },
  });

  const cards = [
    { label: "Total Students", value: stats?.total ?? 0, icon: Users },
    { label: "Active Students", value: stats?.active ?? 0, icon: UserCheck },
    { label: `This Month (${monthLabel(currentMonth())})`, value: formatINR(stats?.monthIncome ?? 0), icon: Calendar },
    { label: `This Year (${new Date().getFullYear()})`, value: formatINR(stats?.yearIncome ?? 0), icon: TrendingUp },
  ];

  const netMonth = stats?.monthNet ?? 0;
  const netYear = stats?.yearNet ?? 0;

  return (
    <div className="space-y-6">
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold">Welcome to VIBES STUDIO</h1>
        <p className="opacity-90 mt-1">Quick view of your studio today.</p>
        <div className="flex gap-2 mt-4 flex-wrap">
          <Button asChild variant="secondary">
            <Link to="/students/new"><Plus className="w-4 h-4 mr-1" /> Add Student</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/bills/new"><Receipt className="w-4 h-4 mr-1" /> New Bill</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-muted-foreground">{c.label}</div>
              <c.icon className="w-4 h-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold mt-2">{c.value}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">Month Expenses</div>
            <TrendingDown className="w-4 h-4 text-destructive" />
          </div>
          <div className="text-2xl font-bold mt-2 text-destructive">{formatINR(stats?.monthExpense ?? 0)}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">Year Expenses</div>
            <TrendingDown className="w-4 h-4 text-destructive" />
          </div>
          <div className="text-2xl font-bold mt-2 text-destructive">{formatINR(stats?.yearExpense ?? 0)}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">Net This Month</div>
            <Wallet className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className={`text-2xl font-bold mt-2 ${netMonth >= 0 ? "text-primary" : "text-destructive"}`}>
            {formatINR(netMonth)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">Net This Year</div>
            <Wallet className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className={`text-2xl font-bold mt-2 ${netYear >= 0 ? "text-primary" : "text-destructive"}`}>
            {formatINR(netYear)}
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Recent Bills</h2>
          <Link to="/bills" className="text-sm text-primary hover:underline">View all</Link>
        </div>
        {!stats?.recent?.length ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No bills yet. Click "New Bill" to add one.</p>
        ) : (
          <div className="divide-y">
            {stats.recent.map((b: any) => (
              <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{b.students?.name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">
                    {monthLabel(b.bill_month)} · {b.payment_mode} · {b.payment_date}
                  </div>
                </div>
                <div className="font-semibold">{formatINR(Number(b.amount))}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
