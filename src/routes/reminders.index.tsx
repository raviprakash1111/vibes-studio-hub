import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle, Bell, Download, FileText, MessageCircle, Phone, Search, Copy,
} from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { computeDues } from "@/lib/dues";
import { downloadDuesCSV, downloadDuesPDF } from "@/lib/pdf";
import { toast } from "sonner";

export const Route = createFileRoute("/reminders/")({
  component: Reminders,
  head: () => ({ meta: [{ title: "Unpaid Reminders — VIBES STUDIO" }] }),
});

const STUDIO_NAME = "VIBES STUDIO";

function Reminders() {
  const [q, setQ] = useState("");
  const [batch, setBatch] = useState("all");
  const [severity, setSeverity] = useState<"all" | "1" | "2" | "3">("all");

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
        .select("student_id, bill_month, amount")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const loading = ls || lb;

  const rows = useMemo(() => {
    return (students as any[])
      .map((s) => {
        const sb = (bills as any[]).filter((b) => b.student_id === s.id);
        const d = computeDues(s, sb);
        return { student: s, ...d };
      })
      .filter((r) => r.unpaidCount > 0)
      .filter((r) => batch === "all" || (r.student.batch || "") === batch)
      .filter((r) =>
        severity === "all" ? true
        : severity === "3" ? r.unpaidCount >= 3
        : severity === "2" ? r.unpaidCount === 2
        : r.unpaidCount === 1
      )
      .filter((r) => {
        if (!q) return true;
        const hay = [r.student.name, r.student.batch, r.student.phone]
          .filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q.toLowerCase());
      })
      .sort((a, b) => b.unpaidAmount - a.unpaidAmount);
  }, [students, bills, q, batch, severity]);

  const batchOptions = useMemo(() => {
    const set = new Set<string>();
    (students as any[]).forEach((s) => s.batch && set.add(s.batch));
    return Array.from(set).sort();
  }, [students]);

  const totalDue = rows.reduce((s, r) => s + r.unpaidAmount, 0);
  const totalMonths = rows.reduce((s, r) => s + r.unpaidCount, 0);
  const critical = rows.filter((r) => r.unpaidCount >= 3).length;

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (q) parts.push(`Search: "${q}"`);
    if (batch !== "all") parts.push(`Batch: ${batch}`);
    if (severity !== "all") parts.push(`Severity: ${severity === "3" ? "3+ months" : `${severity} month`}`);
    return parts.join(" · ") || "All outstanding dues";
  }, [q, batch, severity]);

  const exportCSV = () => downloadDuesCSV(rows as any, filterSummary, "vibes-reminders.csv");
  const exportPDF = () => downloadDuesPDF(rows as any, filterSummary);

  const remindOne = (r: typeof rows[number]) => {
    const phone = String(r.student.phone || "").replace(/\D/g, "");
    const unpaidList = r.months.filter((m: any) => !m.paid).map((m: any) => monthLabel(m.month)).join(", ");
    const msg = `Hi ${r.student.name}, this is a friendly reminder from ${STUDIO_NAME}. You have ${r.unpaidCount} unpaid month${r.unpaidCount === 1 ? "" : "s"} (${unpaidList}) totaling ${formatINR(r.unpaidAmount)}. Please clear at your earliest convenience. Thank you!`;
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  };

  const copyOne = async (r: typeof rows[number]) => {
    const unpaidList = r.months.filter((m: any) => !m.paid).map((m: any) => monthLabel(m.month)).join(", ");
    const msg = `Hi ${r.student.name}, friendly reminder: ${r.unpaidCount} unpaid month${r.unpaidCount === 1 ? "" : "s"} (${unpaidList}) — ${formatINR(r.unpaidAmount)} due. — ${STUDIO_NAME}`;
    try { await navigator.clipboard.writeText(msg); toast.success("Reminder copied"); }
    catch { toast.error("Copy failed"); }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
          <Bell className="w-5 h-5 md:w-6 md:h-6 text-rose-500" />
          Unpaid Reminders
        </h1>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="h-10" onClick={exportCSV} disabled={rows.length === 0}>
            <Download className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">CSV</span>
          </Button>
          <Button size="sm" className="h-10" onClick={exportPDF} disabled={rows.length === 0}
            style={{ background: "var(--gradient-vibes)" }}>
            <FileText className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="p-3 border-rose-200 bg-rose-50/60">
          <div className="text-[10px] sm:text-xs uppercase tracking-wide text-rose-700">Total Due</div>
          <div className="text-lg sm:text-2xl font-bold mt-1 text-rose-700">{formatINR(totalDue)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[10px] sm:text-xs uppercase tracking-wide text-muted-foreground">Students</div>
          <div className="text-lg sm:text-2xl font-bold mt-1">{rows.length}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[10px] sm:text-xs uppercase tracking-wide text-muted-foreground">Critical (3+)</div>
          <div className="text-lg sm:text-2xl font-bold mt-1 text-amber-600">{critical}</div>
        </Card>
      </div>

      <Card className="p-3 space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, batch, or phone"
            className="h-10 pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select value={batch} onValueChange={setBatch}>
            <SelectTrigger className="h-10"><SelectValue placeholder="Batch" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All batches</SelectItem>
              {batchOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={severity} onValueChange={(v: any) => setSeverity(v)}>
            <SelectTrigger className="h-10"><SelectValue placeholder="Severity" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All severities</SelectItem>
              <SelectItem value="1">1 month overdue</SelectItem>
              <SelectItem value="2">2 months overdue</SelectItem>
              <SelectItem value="3">Critical (3+ months)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="text-xs text-muted-foreground">
          {totalMonths} unpaid month{totalMonths === 1 ? "" : "s"} across {rows.length} student{rows.length === 1 ? "" : "s"}
        </div>
      </Card>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center">
          <Bell className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
          <div className="text-sm font-medium">All caught up</div>
          <div className="text-xs text-muted-foreground mt-1">
            No students match these filters with outstanding dues.
          </div>
        </Card>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const crit = r.unpaidCount >= 3;
            const warn = r.unpaidCount === 2;
            const tone = crit ? "border-rose-300 bg-rose-50/50"
              : warn ? "border-amber-300 bg-amber-50/50"
              : "border-border";
            const badgeTone = crit ? "bg-rose-600 text-white"
              : warn ? "bg-amber-500 text-white"
              : "bg-muted text-foreground";
            const unpaidMonths = r.months.filter((m: any) => !m.paid).slice(0, 6);
            return (
              <Card key={r.student.id} className={`p-3 border-l-4 ${tone}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to="/students/$id"
                        params={{ id: r.student.id }}
                        className="font-semibold truncate hover:underline"
                      >
                        {r.student.name}
                      </Link>
                      <Badge className={`text-[10px] ${badgeTone}`}>
                        {r.unpaidCount} unpaid
                      </Badge>
                      {crit && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-700">
                          <AlertCircle className="w-3 h-3" /> Critical
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 truncate">
                      {r.student.batch || "No batch"}
                      {r.student.phone ? ` · ${r.student.phone}` : ""}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {unpaidMonths.map((m: any) => (
                        <span key={m.month}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-background border">
                          {monthLabel(m.month)}
                        </span>
                      ))}
                      {r.unpaidCount > unpaidMonths.length && (
                        <span className="text-[10px] text-muted-foreground px-1.5 py-0.5">
                          +{r.unpaidCount - unpaidMonths.length} more
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-lg font-bold ${crit ? "text-rose-700" : warn ? "text-amber-700" : ""}`}>
                      {formatINR(r.unpaidAmount)}
                    </div>
                    <div className="flex gap-1 justify-end mt-2">
                      {r.student.phone && (
                        <Button asChild size="icon" variant="ghost" className="h-8 w-8" title="Call">
                          <a href={`tel:${r.student.phone}`}><Phone className="w-4 h-4" /></a>
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-8 w-8" title="Copy reminder"
                        onClick={() => copyOne(r)}>
                        <Copy className="w-4 h-4" />
                      </Button>
                      <Button size="icon" className="h-8 w-8 bg-emerald-600 hover:bg-emerald-700 text-white"
                        title="WhatsApp reminder"
                        onClick={() => remindOne(r)}>
                        <MessageCircle className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}