import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { AlertCircle, Bell, CalendarClock, CheckCircle2, ClipboardCopy, Download, Mail, MessageCircle, MessageSquareText, Plus, RotateCcw, Rows3, Rows4, Save, Search, Send, Trash2, XCircle } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { computeDues } from "@/lib/dues";
import { downloadDuesCSV } from "@/lib/pdf";
import { toast } from "sonner";

type DuesPreset = {
  name: string;
  q: string;
  batchFilter: string;
  monthFilter: string;
  sortBy: string;
};
const PRESETS_KEY = "dues-presets-v1";
const TEMPLATE_KEY = "dues-wa-template-v1";
const TEMPLATE_BY_MONTH_KEY = "dues-wa-template-by-month-v1";
type TemplateByMonth = Record<string, string>;
const loadTemplateByMonth = (): TemplateByMonth => {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(TEMPLATE_BY_MONTH_KEY) || "{}"); } catch { return {}; }
};
const saveTemplateByMonth = (map: TemplateByMonth) => {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(TEMPLATE_BY_MONTH_KEY, JSON.stringify(map)); } catch {}
};
const getTemplateForMonth = (month: string): string | null => {
  if (month === "all") return null;
  const map = loadTemplateByMonth();
  return map[month] ?? null;
};
const BULK_SEL_KEY = "dues-bulk-selection-v1";
type BulkSelectionMap = Record<string, string[]>;
const loadBulkSelection = (month: string): Set<string> => {
  if (typeof window === "undefined" || month === "all") return new Set();
  try {
    const all: BulkSelectionMap = JSON.parse(localStorage.getItem(BULK_SEL_KEY) || "{}");
    return new Set(all[month] || []);
  } catch { return new Set(); }
};
const saveBulkSelection = (month: string, ids: Set<string>) => {
  if (typeof window === "undefined" || month === "all") return;
  try {
    const all: BulkSelectionMap = JSON.parse(localStorage.getItem(BULK_SEL_KEY) || "{}");
    all[month] = Array.from(ids);
    localStorage.setItem(BULK_SEL_KEY, JSON.stringify(all));
  } catch {}
};
const DEFAULT_TEMPLATE =
  "Hi {name}, this is a friendly reminder from {studio} regarding fees for {month}. Amount due: {amount}. Please clear at your earliest convenience. Thank you!";
const STUDIO_NAME = "VIBES STUDIO";
const renderTemplate = (
  tpl: string,
  vars: { name: string; month: string; amount: string; studio?: string }
) =>
  tpl
    .replace(/\{name\}/g, vars.name)
    .replace(/\{month\}/g, vars.month)
    .replace(/\{amount\}/g, vars.amount)
    .replace(/\{studio\}/g, vars.studio ?? STUDIO_NAME);
const cacheLocalPresets = (p: DuesPreset[]) => {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(p)); } catch {}
};
const loadCachedPresets = (): DuesPreset[] => {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || "[]"); } catch { return []; }
};
const dbToPreset = (r: any): DuesPreset => ({
  name: r.name,
  q: r.q ?? "",
  batchFilter: r.batch_filter ?? "all",
  monthFilter: r.month_filter ?? "all",
  sortBy: r.sort_by ?? "amount_desc",
});

export const Route = createFileRoute("/dues/")({
  component: Dues,
  head: () => ({ meta: [{ title: "Overdue / Dues — VIBES STUDIO" }] }),
});

function Dues() {
  const [q, setQ] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [sortBy, setSortBy] = useState("amount_desc");
  const [compact, setCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("dues-compact") === "1";
  });
  const [page, setPage] = useState(1);
  const [presets, setPresets] = useState<DuesPreset[]>(() => loadCachedPresets());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [templateOpen, setTemplateOpen] = useState(false);
  const [template, setTemplate] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_TEMPLATE;
    return localStorage.getItem(TEMPLATE_KEY) || DEFAULT_TEMPLATE;
  });
  const [draftTemplate, setDraftTemplate] = useState<string>(template);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sendStatus, setSendStatus] = useState<Record<string, "success" | "failed">>({});
  const [confirmSearch, setConfirmSearch] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState<string>("");
  const [scheduledJobs, setScheduledJobs] = useState<
    Array<{ id: string; at: string; month: string; count: number }>
  >([]);
  const pageSize = compact ? 50 : 20;

  // Restore per-month WhatsApp template when month changes
  useEffect(() => {
    if (monthFilter === "all") {
      const global = (typeof window !== "undefined" && localStorage.getItem(TEMPLATE_KEY)) || DEFAULT_TEMPLATE;
      setTemplate(global);
      setDraftTemplate(global);
      return;
    }
    const perMonth = getTemplateForMonth(monthFilter);
    const global = (typeof window !== "undefined" && localStorage.getItem(TEMPLATE_KEY)) || DEFAULT_TEMPLATE;
    const next = perMonth ?? global;
    setTemplate(next);
    setDraftTemplate(next);
  }, [monthFilter]);

  // Sync presets from server (with localStorage cache fallback).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("dues_presets")
        .select("*")
        .order("name");
      if (cancelled) return;
      if (error) return; // keep local cache
      const next = (data ?? []).map(dbToPreset);
      setPresets(next);
      cacheLocalPresets(next);
    })();
    return () => { cancelled = true; };
  }, []);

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

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedRows = useMemo(
    () => sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [sortedRows, currentPage, pageSize]
  );
  useEffect(() => { setPage(1); }, [q, batchFilter, monthFilter, sortBy, compact]);

  const applyPreset = (name: string) => {
    const p = presets.find((x) => x.name === name);
    if (!p) return;
    setQ(p.q); setBatchFilter(p.batchFilter); setMonthFilter(p.monthFilter); setSortBy(p.sortBy);
    toast.success(`Loaded "${p.name}"`);
  };
  const saveCurrentAsPreset = async () => {
    const name = window.prompt("Name this preset (e.g. 'This month overdue')");
    if (!name) return;
    const row = {
      name,
      q,
      batch_filter: batchFilter,
      month_filter: monthFilter,
      sort_by: sortBy,
    };
    const { error } = await supabase
      .from("dues_presets")
      .upsert(row, { onConflict: "name" });
    if (error) { toast.error("Could not save preset"); return; }
    const next = [...presets.filter((p) => p.name !== name), { name, q, batchFilter, monthFilter, sortBy }]
      .sort((a, b) => a.name.localeCompare(b.name));
    setPresets(next); cacheLocalPresets(next);
    toast.success(`Saved "${name}" — synced to all devices`);
  };
  const deletePreset = async (name: string) => {
    const { error } = await supabase.from("dues_presets").delete().eq("name", name);
    if (error) { toast.error("Could not delete preset"); return; }
    const next = presets.filter((p) => p.name !== name);
    setPresets(next); cacheLocalPresets(next);
  };

  // Filter summary + CSV export for current view.
  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (q) parts.push(`Search: "${q}"`);
    if (batchFilter !== "all") parts.push(`Batch: ${batchFilter}`);
    if (monthFilter !== "all") parts.push(`Month: ${monthLabel(monthFilter)}`);
    parts.push(`Sort: ${sortBy}`);
    parts.push(`View: ${compact ? "Compact" : "Comfortable"}`);
    return parts.join(" · ");
  }, [q, batchFilter, monthFilter, sortBy, compact]);

  // Per-row reminder helpers (email + copy text + WhatsApp).
  const reminderText = (r: typeof sortedRows[number]) => {
    const monthTxt = monthFilter !== "all" ? monthLabel(monthFilter) : "your pending months";
    return renderTemplate(template, {
      name: r.student.name,
      month: monthTxt,
      amount: formatINR(r.unpaidAmount),
    });
  };
  const emailReminder = (r: typeof sortedRows[number]) => {
    const subject = encodeURIComponent(
      `VIBES STUDIO Fee Reminder — ${monthFilter !== "all" ? monthLabel(monthFilter) : "Pending Fees"}`
    );
    const body = encodeURIComponent(reminderText(r));
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };
  const copyReminder = async (r: typeof sortedRows[number]) => {
    try { await navigator.clipboard.writeText(reminderText(r)); toast.success("Reminder copied"); }
    catch { toast.error("Copy failed"); }
  };

  const openBulkDialog = () => {
    if (monthFilter === "all" || overdueForMonth.length === 0) return;
    const saved = loadBulkSelection(monthFilter);
    const validIds = new Set(overdueForMonth.map((r) => r.student.id));
    const restored = new Set(Array.from(saved).filter((id) => validIds.has(id)));
    setSelectedIds(
      restored.size > 0 ? restored : new Set(overdueForMonth.map((r) => r.student.id))
    );
    setSendStatus({});
    setConfirmSearch("");
    setBulkOpen(true);
  };

  const markSent = (studentId: string, url: string) => {
    const w = window.open(url, "_blank");
    setSendStatus((prev) => ({
      ...prev,
      [studentId]: w ? "success" : "failed",
    }));
  };

  const scheduleBulkSend = () => {
    const selected = overdueForMonth.filter((r) => selectedIds.has(r.student.id));
    if (selected.length === 0) { toast.info("No students selected"); return; }
    if (!scheduleAt) { toast.error("Pick a date and time"); return; }
    const when = new Date(scheduleAt).getTime();
    const delay = when - Date.now();
    if (Number.isNaN(when)) { toast.error("Invalid date/time"); return; }
    if (delay <= 0) { toast.error("Pick a future time"); return; }
    const jobId = `${Date.now()}`;
    const monthTxt = monthLabel(monthFilter);
    const snapshot = selected.map((r) => ({
      id: r.student.id,
      name: r.student.name,
      phone: String(r.student.phone || "").replace(/\D/g, ""),
      amount: r.unpaidAmount,
    }));
    setScheduledJobs((prev) => [
      ...prev,
      { id: jobId, at: scheduleAt, month: monthFilter, count: snapshot.length },
    ]);
    setTimeout(() => {
      snapshot.forEach((s, i) => {
        const msg = renderTemplate(template, {
          name: s.name, month: monthTxt, amount: formatINR(s.amount),
        });
        const url = s.phone
          ? `https://wa.me/${s.phone}?text=${encodeURIComponent(msg)}`
          : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        setTimeout(() => window.open(url, "_blank"), i * 350);
      });
      toast.success(`Scheduled reminder fired for ${snapshot.length} student${snapshot.length === 1 ? "" : "s"}`);
      setScheduledJobs((prev) => prev.filter((j) => j.id !== jobId));
    }, delay);
    toast.success(`Scheduled ${snapshot.length} reminder${snapshot.length === 1 ? "" : "s"} for ${new Date(when).toLocaleString()}`);
    setScheduleOpen(false);
    setScheduleAt("");
  };
  const remindOneOnWhatsApp = (r: typeof sortedRows[number]) => {
    const phone = String(r.student.phone || "").replace(/\D/g, "");
    const msg = reminderText(r);
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  };
  const copySelectedMessages = () => {
    const selected = overdueForMonth.filter((r) => selectedIds.has(r.student.id));
    if (selected.length === 0) { toast.info("No students selected"); return; }
    const monthTxt = monthLabel(monthFilter);
    const lines = selected.map((r) => {
      const phone = String(r.student.phone || "").replace(/\D/g, "");
      const msg = renderTemplate(template, {
        name: r.student.name,
        month: monthTxt,
        amount: formatINR(r.unpaidAmount),
      });
      return `${r.student.name}${phone ? ` (${phone})` : ""}:\n${msg}`;
    });
    const fullText = `*${STUDIO_NAME} — Fee Reminders (${monthTxt})*\n\n${lines.join("\n\n")}`;
    navigator.clipboard.writeText(fullText).then(() => toast.success("Copied all reminder messages")).catch(() => toast.error("Copy failed"));
  };
  const toggleStudentSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      saveBulkSelection(monthFilter, next);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <AlertCircle className="w-6 h-6 text-destructive" /> Overdue / Dues
        </h1>
        <div className="flex gap-2 flex-wrap">
          {monthFilter !== "all" && overdueForMonth.length > 0 && (
            <Button
              size="sm"
              onClick={openBulkDialog}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <MessageCircle className="w-4 h-4 mr-1" /> Bulk remind ({overdueForMonth.length})
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={saveCurrentAsPreset}>
            <Save className="w-4 h-4 mr-1" /> Save preset
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => { setDraftTemplate(template); setTemplateOpen(true); }}
            title="Edit WhatsApp reminder message template"
          >
            <MessageSquareText className="w-4 h-4 mr-1" /> Template
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={sortedRows.length === 0}
            onClick={() => downloadDuesCSV(sortedRows as any, filterSummary)}
            title="Export current Dues view (respects filters, sort, view mode)"
          >
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const next = !compact;
              setCompact(next);
              try { localStorage.setItem("dues-compact", next ? "1" : "0"); } catch {}
            }}
          >
            {compact ? <Rows4 className="w-4 h-4 mr-1" /> : <Rows3 className="w-4 h-4 mr-1" />}
            {compact ? "Comfortable" : "Compact"}
          </Button>
        </div>
      </div>

      {presets.length > 0 && (
        <Card className="p-2 flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground ml-1">Presets:</span>
          {presets.map((p) => (
            <span key={p.name} className="inline-flex items-center gap-1 bg-muted rounded-full pl-3 pr-1 py-0.5">
              <button className="text-xs font-medium hover:underline" onClick={() => applyPreset(p.name)}>
                {p.name}
              </button>
              <button
                className="rounded-full hover:bg-destructive/10 p-0.5"
                title="Delete preset"
                onClick={() => deletePreset(p.name)}
              >
                <Trash2 className="w-3 h-3 text-destructive" />
              </button>
            </span>
          ))}
        </Card>
      )}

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
            {pagedRows.map((r) => {
              const unpaid = r.months.filter((m) => !m.paid).map((m) => m.month);
              const flagged = monthFilter !== "all" && unpaid.includes(monthFilter);
              return (
                <div
                  key={r.student.id}
                  className={`${compact ? "py-2 px-3" : "p-4"} flex items-center justify-between gap-3 flex-wrap ${
                    flagged ? "bg-destructive/5" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        to="/students/$id"
                        params={{ id: r.student.id }}
                        className={`font-medium hover:underline ${compact ? "text-sm" : ""}`}
                      >
                        {r.student.name}
                      </Link>
                      {flagged && (
                        <Badge className={`bg-destructive text-destructive-foreground ${compact ? "text-[10px] py-0 px-1.5" : ""}`}>Overdue</Badge>
                      )}
                    </div>
                    {!compact && (
                      <>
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
                      </>
                    )}
                    {compact && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        {r.student.batch || "—"} · {r.unpaidCount} mo
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      {!compact && <div className="text-xs text-muted-foreground">{r.unpaidCount} mo due</div>}
                      <div className={`font-bold text-destructive ${compact ? "text-sm" : ""}`}>{formatINR(r.unpaidAmount)}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      title={r.student.phone ? `WhatsApp ${r.student.phone}` : "Share via WhatsApp"}
                      onClick={() => remindOneOnWhatsApp(r)}
                      className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      title="Email reminder"
                      onClick={() => emailReminder(r)}
                    >
                      <Mail className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      title="Copy reminder text"
                      onClick={() => copyReminder(r)}
                    >
                      <ClipboardCopy className="w-4 h-4" />
                    </Button>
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

      {sortedRows.length > pageSize && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-muted-foreground">
            Page {currentPage} of {pageCount} · {sortedRows.length} students
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Prev</Button>
            <Button size="sm" variant="outline" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
          </div>
        </div>
      )}

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk WhatsApp Reminders</DialogTitle>
            <DialogDescription>
              {monthFilter !== "all" ? monthLabel(monthFilter) : "Selected month"} — {overdueForMonth.length} student{overdueForMonth.length === 1 ? "" : "s"} overdue
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Checkbox
                id="select-all"
                checked={overdueForMonth.length > 1 && selectedIds.size === overdueForMonth.length}
                onCheckedChange={(checked) => {
                  const next = checked
                    ? new Set(overdueForMonth.map((r) => r.student.id))
                    : new Set<string>();
                  setSelectedIds(next);
                  saveBulkSelection(monthFilter, next);
                }}
              />
              <label htmlFor="select-all" className="text-sm font-medium cursor-pointer">
                Select all
              </label>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setDraftTemplate(template); setTemplateOpen(true); }}
                title="Edit the message once — preview updates for all selected students"
              >
                <MessageSquareText className="w-4 h-4 mr-1" /> Edit message
              </Button>
              <Button size="sm" variant="outline" onClick={copySelectedMessages} disabled={selectedIds.size === 0}>
                <ClipboardCopy className="w-4 h-4 mr-1" /> Copy ({selectedIds.size})
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setScheduleOpen(true)}
                disabled={selectedIds.size === 0}
                title="Schedule WhatsApp reminders for a future date/time"
              >
                <CalendarClock className="w-4 h-4 mr-1" /> Schedule
              </Button>
            </div>
          </div>
          {(() => {
            const sentOk = Object.values(sendStatus).filter((s) => s === "success").length;
            const sentFail = Object.values(sendStatus).filter((s) => s === "failed").length;
            const pending = selectedIds.size - sentOk - sentFail;
            if (selectedIds.size === 0) return null;
            return (
              <div className="mb-2 rounded-md border bg-muted/40 px-3 py-2 text-xs flex items-center gap-3 flex-wrap">
                <span className="font-medium">Send status:</span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {sentOk} opened
                </span>
                <span className="inline-flex items-center gap-1 text-destructive">
                  <XCircle className="w-3.5 h-3.5" /> {sentFail} failed
                </span>
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  {Math.max(0, pending)} pending
                </span>
                {(sentOk + sentFail) > 0 && (
                  <button
                    className="ml-auto text-[11px] underline text-muted-foreground hover:text-foreground"
                    onClick={() => setSendStatus({})}
                  >
                    Reset
                  </button>
                )}
              </div>
            );
          })()}
          {scheduledJobs.length > 0 && (
            <div className="mb-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs">
              <div className="font-medium text-amber-900 mb-1">Scheduled (active this session)</div>
              {scheduledJobs.map((j) => (
                <div key={j.id} className="flex items-center justify-between text-amber-900">
                  <span>{monthLabel(j.month)} · {j.count} student{j.count === 1 ? "" : "s"}</span>
                  <span>{new Date(j.at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-2">
            {overdueForMonth.map((r) => {
              const phone = String(r.student.phone || "").replace(/\D/g, "");
              const selected = selectedIds.has(r.student.id);
              const msg = renderTemplate(template, {
                name: r.student.name,
                month: monthLabel(monthFilter),
                amount: formatINR(r.unpaidAmount),
              });
              const url = phone
                ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
                : `https://wa.me/?text=${encodeURIComponent(msg)}`;
              return (
                <div
                  key={r.student.id}
                  className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${selected ? "border-emerald-300 bg-emerald-50/40" : "border-border"}`}
                >
                  <div className="flex items-center gap-2 min-w- 0 flex-1">
                    <Checkbox
                      checked={selected}
                      onCheckedChange={() => toggleStudentSelection(r.student.id)}
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{r.student.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {phone ? phone : "No phone"} · {formatINR(r.unpaidAmount)}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    onClick={() => markSent(r.student.id, url)}
                  >
                    {sendStatus[r.student.id] === "success" ? (
                      <><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Sent</>
                    ) : sendStatus[r.student.id] === "failed" ? (
                      <><XCircle className="w-3.5 h-3.5 mr-1" /> Retry</>
                    ) : (
                      <><Send className="w-3.5 h-3.5 mr-1" /> Send</>
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between pt-2">
            <div className="text-xs text-muted-foreground">
              {selectedIds.size} selected · Preview before opening WhatsApp
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setBulkOpen(false)}>Close</Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={selectedIds.size === 0}
                onClick={() => setConfirmOpen(true)}
              >
                <Send className="w-4 h-4 mr-1" /> Preview & Send ({selectedIds.size})
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>WhatsApp Reminder Template</DialogTitle>
            <DialogDescription>
              {monthFilter !== "all"
                ? `Editing template for ${monthLabel(monthFilter)}. Saved per month.`
                : "Editing default template (used when no month is selected)."}{" "}
              Placeholders:{" "}
              <code>{"{name}"}</code>, <code>{"{month}"}</code>,{" "}
              <code>{"{amount}"}</code>, <code>{"{studio}"}</code>.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={draftTemplate}
            onChange={(e) => setDraftTemplate(e.target.value)}
            rows={6}
            className="font-mono text-sm"
          />
          <div className="rounded-md bg-muted p-3 text-xs">
            <div className="font-semibold mb-1 text-muted-foreground">Preview</div>
            <div className="whitespace-pre-wrap">
              {renderTemplate(draftTemplate || DEFAULT_TEMPLATE, {
                name: "Aarav",
                month: monthFilter !== "all" ? monthLabel(monthFilter) : "March 2026",
                amount: formatINR(1500),
              })}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 gap-2 flex-wrap">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDraftTemplate(DEFAULT_TEMPLATE)}
            >
              <RotateCcw className="w-4 h-4 mr-1" /> Reset to default
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setTemplateOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const next = (draftTemplate || "").trim() || DEFAULT_TEMPLATE;
                  setTemplate(next);
                  try {
                    if (monthFilter !== "all") {
                      const map = loadTemplateByMonth();
                      map[monthFilter] = next;
                      saveTemplateByMonth(map);
                    } else {
                      localStorage.setItem(TEMPLATE_KEY, next);
                    }
                  } catch {}
                  setTemplateOpen(false);
                  toast.success(
                    monthFilter !== "all"
                      ? `Template saved for ${monthLabel(monthFilter)}`
                      : "Default template saved"
                  );
                }}
              >
                Save template
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirm WhatsApp Messages</DialogTitle>
            <DialogDescription>
              Review the exact message for each student. Clicking "Open WhatsApp" launches a new tab per recipient.
            </DialogDescription>
          </DialogHeader>
          {scheduledJobs.filter((j) => j.month === monthFilter).length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs space-y-1">
              <div className="font-medium text-amber-900 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" /> Scheduled for this month
              </div>
              {scheduledJobs
                .filter((j) => j.month === monthFilter)
                .map((j) => (
                  <div key={j.id} className="text-amber-900">
                    {new Date(j.at).toLocaleString()} · {j.count} recipient{j.count === 1 ? "" : "s"}
                  </div>
                ))}
            </div>
          )}
          <div className="relative mb-2">
            <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={confirmSearch}
              onChange={(e) => setConfirmSearch(e.target.value)}
              placeholder="Filter selected students by name…"
              className="pl-8 h-9"
            />
          </div>
          <div className="space-y-3">
            {overdueForMonth
              .filter((r) => selectedIds.has(r.student.id))
              .filter((r) =>
                !confirmSearch ||
                r.student.name.toLowerCase().includes(confirmSearch.toLowerCase())
              )
              .map((r) => {
                const phone = String(r.student.phone || "").replace(/\D/g, "");
                const msg = renderTemplate(template, {
                  name: r.student.name,
                  month: monthFilter !== "all" ? monthLabel(monthFilter) : "your pending months",
                  amount: formatINR(r.unpaidAmount),
                });
                const url = phone
                  ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
                  : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                const st = sendStatus[r.student.id];
                return (
                  <div key={r.student.id} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="min-w-0">
                        <div className="font-medium text-sm truncate flex items-center gap-1.5">
                          {r.student.name}
                          {st === "success" && (
                            <Badge variant="outline" className="border-emerald-300 text-emerald-700 gap-1 px-1.5 py-0">
                              <CheckCircle2 className="w-3 h-3" /> Opened
                            </Badge>
                          )}
                          {st === "failed" && (
                            <Badge variant="outline" className="border-destructive/50 text-destructive gap-1 px-1.5 py-0">
                              <XCircle className="w-3 h-3" /> Failed
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {phone || "No phone"} · {formatINR(r.unpaidAmount)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                        onClick={() => markSent(r.student.id, url)}
                      >
                        <Send className="w-3.5 h-3.5 mr-1" />
                        {st === "failed" ? "Retry" : st === "success" ? "Reopen" : "Open WhatsApp"}
                      </Button>
                    </div>
                    <div className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">{msg}</div>
                  </div>
                );
              })}
            {selectedIds.size === 0 && (
              <div className="text-sm text-muted-foreground">No students selected.</div>
            )}
          </div>
          <div className="flex items-center justify-between pt-2 gap-2 flex-wrap">
            <div className="text-xs text-muted-foreground">
              {selectedIds.size} message{selectedIds.size === 1 ? "" : "s"} ready
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(false)}>
                Back
              </Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  const selected = overdueForMonth.filter((r) => selectedIds.has(r.student.id));
                  const monthTxt = monthFilter !== "all" ? monthLabel(monthFilter) : "your pending months";
                  selected.forEach((r, i) => {
                    const phone = String(r.student.phone || "").replace(/\D/g, "");
                    const msg = renderTemplate(template, {
                      name: r.student.name,
                      month: monthTxt,
                      amount: formatINR(r.unpaidAmount),
                    });
                    const url = phone
                      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
                      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                    setTimeout(() => {
                      const w = window.open(url, "_blank");
                      setSendStatus((prev) => ({ ...prev, [r.student.id]: w ? "success" : "failed" }));
                    }, i * 350);
                  });
                  toast.success(`Opening WhatsApp for ${selected.length} student${selected.length === 1 ? "" : "s"}`);
                  setConfirmOpen(false);
                }}
              >
                <Send className="w-4 h-4 mr-1" /> Open all
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule WhatsApp Reminders</DialogTitle>
            <DialogDescription>
              Pick a date and time. We'll open WhatsApp tabs for the {selectedIds.size} selected student{selectedIds.size === 1 ? "" : "s"} when the time arrives. Keep this tab open until then.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Send at</label>
            <Input
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" onClick={() => setScheduleOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={scheduleBulkSend}
            >
              <CalendarClock className="w-4 h-4 mr-1" /> Schedule
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
