import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, Search, Trash2 } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/bills/")({
  component: BillsList,
  head: () => ({ meta: [{ title: "Bill Book — VIBES STUDIO" }] }),
});

function BillsList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data: bills = [] } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("*, students(name, batch)")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const filtered = useMemo(
    () =>
      bills.filter((b: any) =>
        [b.students?.name, b.students?.batch, b.bill_month, b.payment_mode]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      ),
    [bills, q]
  );

  const total = filtered.reduce((s: number, b: any) => s + Number(b.amount), 0);

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bills").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill deleted");
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Bill Book</h1>
        <Button asChild style={{ background: "var(--gradient-vibes)" }}>
          <Link to="/bills/new"><Plus className="w-4 h-4 mr-1" /> New Bill</Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search by student, month, payment mode…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="text-sm text-muted-foreground">
        Showing {filtered.length} bills · Total <span className="font-semibold text-foreground">{formatINR(total)}</span>
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No bills found.</div>
        ) : (
          <div className="divide-y">
            {filtered.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="font-medium truncate">{b.students?.name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {monthLabel(b.bill_month)} · paid on {b.payment_date}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge variant="outline">{b.payment_mode}</Badge>
                  <div className="font-semibold">{formatINR(Number(b.amount))}</div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="icon" variant="ghost"><Trash2 className="w-4 h-4 text-destructive" /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this bill?</AlertDialogTitle>
                        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => del.mutate(b.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}