import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, ArrowLeft, Share2, Mail, MessageCircle, Link as LinkIcon } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { downloadReceiptPDF, getReceiptPDFDataUrl } from "@/lib/pdf";
import {
  copyReceiptLink,
  emailReceipt,
  shareReceipt,
  whatsappReceipt,
} from "@/lib/receipt-actions";

export const Route = createFileRoute("/receipts/$id")({
  component: ReceiptPage,
  head: () => ({ meta: [{ title: "Receipt — VIBES STUDIO" }] }),
});

function ReceiptPage() {
  const { id } = Route.useParams();
  const { data: bill, isLoading } = useQuery({
    queryKey: ["receipt", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bills")
        .select("*, students(name, batch, phone)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const previewUrl = useMemo(
    () => (bill ? getReceiptPDFDataUrl(bill as any, (bill as any).students?.name) : ""),
    [bill]
  );

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading receipt…</div>;
  }
  if (!bill) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="text-muted-foreground">Receipt not found.</div>
        <Button asChild variant="outline">
          <Link to="/bills"><ArrowLeft className="w-4 h-4 mr-1" /> Back to Bills</Link>
        </Button>
      </div>
    );
  }

  const b: any = bill;
  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Receipt</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/bills"><ArrowLeft className="w-4 h-4 mr-1" /> Back to Bills</Link>
        </Button>
      </div>

      <div className="grid md:grid-cols-[1fr_320px] gap-4">
        <Card className="p-3 order-2 md:order-1">
          <iframe
            title="Receipt"
            src={previewUrl}
            className="w-full h-[70vh] rounded border bg-white"
          />
        </Card>

        <Card className="p-5 space-y-4 order-1 md:order-2 h-fit">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Receipt #</div>
            <div className="font-mono font-semibold">{String(b.id).slice(0, 8).toUpperCase()}</div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Student</span>
              <span className="font-medium text-right">{b.students?.name ?? "—"}</span>
            </div>
            {b.students?.batch && (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Batch</span>
                <span className="font-medium text-right">{b.students.batch}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Month</span>
              <span className="font-medium text-right">{monthLabel(b.bill_month)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Paid on</span>
              <span className="font-medium text-right">{b.payment_date}</span>
            </div>
            <div className="flex justify-between gap-3 items-center">
              <span className="text-muted-foreground">Mode</span>
              <Badge variant="outline">{b.payment_mode}</Badge>
            </div>
            {b.notes && (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Notes</span>
                <span className="font-medium text-right">{b.notes}</span>
              </div>
            )}
          </div>

          <div className="pt-3 border-t">
            <div className="text-xs text-muted-foreground">Amount Paid</div>
            <div className="text-3xl font-bold" style={{ color: "var(--brand-pink, #e84393)" }}>
              {formatINR(Number(b.amount))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button
              className="col-span-2"
              style={{ background: "var(--gradient-vibes)" }}
              onClick={() => downloadReceiptPDF(b, b.students?.name)}
            >
              <Download className="w-4 h-4 mr-1" /> Download PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => shareReceipt(b)}>
              <Share2 className="w-4 h-4 mr-1" /> Share
            </Button>
            <Button variant="outline" size="sm" onClick={() => whatsappReceipt(b)}>
              <MessageCircle className="w-4 h-4 mr-1" /> WhatsApp
            </Button>
            <Button variant="outline" size="sm" onClick={() => emailReceipt(b)}>
              <Mail className="w-4 h-4 mr-1" /> Email
            </Button>
            <Button variant="outline" size="sm" onClick={() => copyReceiptLink(b)}>
              <LinkIcon className="w-4 h-4 mr-1" /> Copy link
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}