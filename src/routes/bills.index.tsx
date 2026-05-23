import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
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
import { Download, Eye, FileText, Layers, Link as LinkIcon, Mail, MessageCircle, Plus, Rows3, Rows4, Search, Share2, Trash2 } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { toast } from "sonner";
import {
  downloadBillsCSV,
  downloadBillsPDF,
  downloadReceiptPDF,
  getReceiptPDFBlob,
  getReceiptPDFDataUrl,
} from "@/lib/pdf";
import {
  copyReceiptLink,
  emailReceipt,
  shareReceipt,
  whatsappReceipt,
} from "@/lib/receipt-actions";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/bills/")({
  component: BillsList,
  head: () => ({ meta: [{ title: "Bill Book — VIBES STUDIO" }] }),
});

function BillsList() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [studentFilter, setStudentFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("date_desc");
  const [previewBill, setPreviewBill] = useState<any | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [compact, setCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("bills-compact") === "1";
  });
  const [page, setPage] = useState(1);
  const pageSize = compact ? 50 : 25;
  const previewUrl = useMemo(
    () => (previewBill ? getReceiptPDFDataUrl(previewBill, previewBill.students?.name) : ""),
    [previewBill]
  );

  const { data: bills = [] } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("*, students(name, batch, phone)")
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const studentOptions = useMemo(() => {
    const map = new Map<string, string>();
    (bills as any[]).forEach((b) => {
      if (b.student_id && b.students?.name) map.set(b.student_id, b.students.name);
    });
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [bills]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    (bills as any[]).forEach((b) => b.bill_month && set.add(b.bill_month));
    return Array.from(set).sort().reverse();
  }, [bills]);

  const modeOptions = useMemo(() => {
    const set = new Set<string>();
    (bills as any[]).forEach((b) => b.payment_mode && set.add(b.payment_mode));
    return Array.from(set).sort();
  }, [bills]);

  const filtered = useMemo(() => {
    let list = (bills as any[]).filter((b) => {
      if (studentFilter !== "all" && b.student_id !== studentFilter) return false;
      if (monthFilter !== "all" && b.bill_month !== monthFilter) return false;
      if (modeFilter !== "all" && b.payment_mode !== modeFilter) return false;
      if (q) {
        const hay = [b.students?.name, b.students?.batch, b.bill_month, b.payment_mode]
          .filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      switch (sortBy) {
        case "date_asc": return a.payment_date.localeCompare(b.payment_date);
        case "date_desc": return b.payment_date.localeCompare(a.payment_date);
        case "month_asc": return a.bill_month.localeCompare(b.bill_month);
        case "month_desc": return b.bill_month.localeCompare(a.bill_month);
        case "amount_desc": return Number(b.amount) - Number(a.amount);
        case "amount_asc": return Number(a.amount) - Number(b.amount);
        case "student": return (a.students?.name || "").localeCompare(b.students?.name || "");
        default: return 0;
      }
    });
    return list;
  }, [bills, q, studentFilter, monthFilter, modeFilter, sortBy]);

  const total = filtered.reduce((s: number, b: any) => s + Number(b.amount), 0);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedRows = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize]
  );
  // Reset page when filters change
  useEffect(() => { setPage(1); }, [q, studentFilter, monthFilter, modeFilter, sortBy, compact]);

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (studentFilter !== "all") {
      const s = studentOptions.find((x) => x.id === studentFilter);
      parts.push(`Student: ${s?.name ?? studentFilter}`);
    }
    if (monthFilter !== "all") parts.push(`Month: ${monthLabel(monthFilter)}`);
    if (modeFilter !== "all") parts.push(`Mode: ${modeFilter}`);
    if (q) parts.push(`Search: "${q}"`);
    return parts.length ? parts.join(" · ") : "All bills";
  }, [studentFilter, monthFilter, modeFilter, q, studentOptions]);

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
        <div className="flex gap-2 flex-wrap">
          <Button asChild variant="outline">
            <Link to="/bills/bulk"><Layers className="w-4 h-4 mr-1" /> Bulk Add</Link>
          </Button>
          <Button asChild style={{ background: "var(--gradient-vibes)" }}>
            <Link to="/bills/new"><Plus className="w-4 h-4 mr-1" /> New Bill</Link>
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search by student, month, payment mode…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Select value={studentFilter} onValueChange={setStudentFilter}>
          <SelectTrigger><SelectValue placeholder="Student" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All students</SelectItem>
            {studentOptions.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={monthFilter} onValueChange={setMonthFilter}>
          <SelectTrigger><SelectValue placeholder="Bill month" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All months</SelectItem>
            {monthOptions.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={modeFilter} onValueChange={setModeFilter}>
          <SelectTrigger><SelectValue placeholder="Mode" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All modes</SelectItem>
            {modeOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="date_desc">Newest payment</SelectItem>
            <SelectItem value="date_asc">Oldest payment</SelectItem>
            <SelectItem value="month_desc">Bill month ↓</SelectItem>
            <SelectItem value="month_asc">Bill month ↑</SelectItem>
            <SelectItem value="amount_desc">Amount high→low</SelectItem>
            <SelectItem value="amount_asc">Amount low→high</SelectItem>
            <SelectItem value="student">Student A→Z</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm text-muted-foreground">
          Showing {filtered.length} bills · Total <span className="font-semibold text-foreground">{formatINR(total)}</span>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const next = !compact;
              setCompact(next);
              try { localStorage.setItem("bills-compact", next ? "1" : "0"); } catch {}
            }}
            title={compact ? "Switch to comfortable rows" : "Switch to compact rows"}
          >
            {compact ? <Rows4 className="w-4 h-4 mr-1" /> : <Rows3 className="w-4 h-4 mr-1" />}
            {compact ? "Comfortable" : "Compact"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={filtered.length === 0}
            onClick={() => downloadBillsCSV(filtered)}
          >
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={filtered.length === 0}
            onClick={() => downloadBillsPDF(filtered, filterSummary)}
          >
            <FileText className="w-4 h-4 mr-1" /> Export PDF
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No bills found.</div>
        ) : (
          <div className="divide-y">
            {pagedRows.map((b: any) => (
              <div key={b.id} className={`flex items-center justify-between gap-3 ${compact ? "py-1.5 px-3" : "p-4"}`}>
                <div className="min-w-0">
                  <div className={`font-medium truncate ${compact ? "text-sm" : ""}`}>{b.students?.name ?? "—"}</div>
                  {!compact && (
                    <div className="text-xs text-muted-foreground truncate">
                      {monthLabel(b.bill_month)} · paid on {b.payment_date}
                    </div>
                  )}
                  {compact && (
                    <div className="text-[11px] text-muted-foreground truncate">
                      {monthLabel(b.bill_month)} · {b.payment_date}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline" className={compact ? "text-[10px] py-0 px-1.5" : ""}>{b.payment_mode}</Badge>
                  <div className={`font-semibold ${compact ? "text-sm" : ""}`}>{formatINR(Number(b.amount))}</div>
                  <Button
                    size={compact ? "sm" : "icon"}
                    variant="ghost"
                    title="Preview receipt"
                    onClick={() => setPreviewBill(b)}
                  >
                    <Eye className="w-4 h-4" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size={compact ? "sm" : "icon"} variant="ghost"><Trash2 className="w-4 h-4 text-destructive" /></Button>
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

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-muted-foreground">
            Page {currentPage} of {pageCount} · {filtered.length} bills
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Prev</Button>
            <Button size="sm" variant="outline" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
          </div>
        </div>
      )}

      <Dialog
        open={!!previewBill}
        onOpenChange={(o) => {
          if (!o) {
            setPreviewBill(null);
            setDownloaded(false);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Receipt Preview</DialogTitle>
          </DialogHeader>
          {previewBill && (
            <div className="space-y-3">
              <iframe
                title="Receipt preview"
                src={previewUrl}
                className="w-full h-[60vh] rounded border bg-white"
              />
              <div className="text-sm text-muted-foreground">
                {previewBill.students?.name} · {monthLabel(previewBill.bill_month)} ·{" "}
                {formatINR(Number(previewBill.amount))}
              </div>
              {downloaded && (
                <div className="flex flex-wrap gap-2 pt-1 border-t pt-3">
                  <div className="text-xs text-muted-foreground w-full mb-1">
                    Share this receipt:
                  </div>
                  <Button size="sm" variant="outline" onClick={() => shareReceipt(previewBill)}>
                    <Share2 className="w-4 h-4 mr-1" /> Share
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => emailReceipt(previewBill)}>
                    <Mail className="w-4 h-4 mr-1" /> Email
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copyReceiptLink(previewBill)}>
                    Copy link
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/receipts/$id" params={{ id: previewBill.id }} target="_blank">
                      Open link
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPreviewBill(null);
                setDownloaded(false);
              }}
            >
              Close
            </Button>
            <Button
              style={{ background: "var(--gradient-vibes)" }}
              onClick={() => {
                if (previewBill) {
                  downloadReceiptPDF(previewBill, previewBill.students?.name);
                  setDownloaded(true);
                  toast.success("Receipt downloaded");
                }
              }}
            >
              <Download className="w-4 h-4 mr-1" /> Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function receiptSummary(bill: any) {
  const name = bill.students?.name ?? "Student";
  return (
    `VIBES STUDIO — Payment Receipt\n` +
    `Student: ${name}\n` +
    `Month: ${monthLabel(bill.bill_month)}\n` +
    `Amount: ${formatINR(Number(bill.amount))}\n` +
    `Payment Date: ${bill.payment_date}\n` +
    `Mode: ${bill.payment_mode}\n` +
    `Receipt #: ${String(bill.id).slice(0, 8).toUpperCase()}`
  );
}

function receiptLink(bill: any) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/receipts/${bill.id}`;
}

async function shareReceipt(bill: any) {
  const name = bill.students?.name ?? "student";
  const filename = `receipt-${String(name).replace(/\s+/g, "_")}-${bill.bill_month}.pdf`;
  const text = `${receiptSummary(bill)}\n\nView online: ${receiptLink(bill)}`;
  try {
    const blob = getReceiptPDFBlob(bill, bill.students?.name);
    const file = new File([blob], filename, { type: "application/pdf" });
    const navAny = navigator as any;
    if (navAny.canShare && navAny.canShare({ files: [file] })) {
      await navAny.share({
        files: [file],
        title: "VIBES STUDIO Receipt",
        text,
        url: receiptLink(bill),
      });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: "VIBES STUDIO Receipt", text, url: receiptLink(bill) });
      return;
    }
    await navigator.clipboard.writeText(text);
    toast.success("Receipt summary copied — sharing not supported here");
  } catch (e: any) {
    if (e?.name !== "AbortError") toast.error("Could not share");
  }
}

function emailReceipt(bill: any) {
  const subject = encodeURIComponent(
    `VIBES STUDIO Receipt — ${bill.students?.name ?? ""} (${monthLabel(bill.bill_month)})`
  );
  const body = encodeURIComponent(
    `${receiptSummary(bill)}\n\nView online: ${receiptLink(bill)}\n\nPlease find the receipt PDF attached.`
  );
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
  toast.message("Attach the downloaded PDF in your email app");
}

async function copyReceiptLink(bill: any) {
  try {
    await navigator.clipboard.writeText(receiptLink(bill));
    toast.success("Receipt link copied");
  } catch {
    toast.error("Could not copy");
  }
}