import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, ArrowLeft } from "lucide-react";
import { formatINR, monthLabel } from "@/lib/format";
import { downloadReceiptPDF, getReceiptPDFDataUrl } from "@/lib/pdf";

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
        .select("*, students(name, batch)")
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
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Receipt</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/bills"><ArrowLeft className="w-4 h-4 mr-1" /> Bills</Link>
          </Button>
          <Button
            style={{ background: "var(--gradient-vibes)" }}
            onClick={() => downloadReceiptPDF(b, b.students?.name)}
          >
            <Download className="w-4 h-4 mr-1" /> Download PDF
          </Button>
        </div>
      </div>
      <Card className="p-3">
        <iframe
          title="Receipt"
          src={previewUrl}
          className="w-full h-[75vh] rounded border bg-white"
        />
        <div className="text-sm text-muted-foreground mt-3">
          {b.students?.name} · {monthLabel(b.bill_month)} · {formatINR(Number(b.amount))} · {b.payment_mode}
        </div>
      </Card>
    </div>
  );
}