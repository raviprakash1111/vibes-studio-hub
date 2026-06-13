import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Phone, MapPin, Calendar, Printer, ArrowLeft, CreditCard } from "lucide-react";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";

const invoiceSearchSchema = z.object({
  month: z.string().optional(),
});

export const Route = createFileRoute("/families/$id/invoice-print")({
  validateSearch: (search) => invoiceSearchSchema.parse(search),
  component: FamilyInvoicePrintPage,
  head: () => ({ meta: [{ title: "Print Sibling Invoice — VIBES STUDIO" }] }),
});

function FamilyInvoicePrintPage() {
  const { id } = Route.useParams();
  const { month } = Route.useSearch();
  const selectedMonth = month || currentMonth();

  // Queries
  const { data: family, isLoading: isFamilyLoading } = useQuery({
    queryKey: ["family", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("families").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: students = [], isLoading: isStudentsLoading } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: bills = [], isLoading: isBillsLoading } = useQuery({
    queryKey: ["bills"],
    queryFn: async () => {
      const { data, error } = await supabase.from("bills").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Filter linked siblings
  const siblings = useMemo(() => {
    return students.filter((s) => s.family_id === id);
  }, [students, id]);

  // Calculate invoice breakdowns
  const invoiceData = useMemo(() => {
    let totalBase = 0;
    let totalDiscounted = 0;
    let totalPaid = 0;

    const items = siblings.map((sibling) => {
      const baseFee = Number(sibling.monthly_fee) || 0;
      let discountedFee = baseFee;

      if (family) {
        if (family.discount_type === "percentage" && family.discount_value) {
          discountedFee = Math.max(0, baseFee * (1 - family.discount_value / 100));
        } else if (family.discount_type === "flat" && family.discount_value) {
          discountedFee = Math.max(0, baseFee - family.discount_value);
        }
      }

      // Sum bills for this sibling in the selected month
      const paidAmt = bills
        .filter((b) => b.student_id === sibling.id && b.bill_month === selectedMonth)
        .reduce((sum, b) => sum + Number(b.amount), 0);

      const dueAmt = Math.max(0, discountedFee - paidAmt);

      totalBase += baseFee;
      totalDiscounted += discountedFee;
      totalPaid += paidAmt;

      return {
        student: sibling,
        baseFee,
        discountedFee,
        paidAmt,
        dueAmt,
      };
    });

    const totalDue = Math.max(0, totalDiscounted - totalPaid);

    return { items, totalBase, totalDiscounted, totalPaid, totalDue };
  }, [siblings, family, bills, selectedMonth]);

  const handlePrint = () => {
    window.print();
  };

  if (isFamilyLoading || isStudentsLoading || isBillsLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading Sibling Invoice...</div>;
  }

  if (!family) {
    return <div className="p-8 text-center text-muted-foreground">Family group not found.</div>;
  }

  const invoiceNumber = `FAM-${family.id.slice(0, 5).toUpperCase()}-${selectedMonth.replace("-", "")}`;
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6 bg-white text-black min-h-screen">
      {/* Top Action Bar (Hidden during printing) */}
      <div className="flex justify-between items-center gap-3 print:hidden border-b pb-4">
        <Button variant="outline" asChild size="sm">
          <Link to="/families/$id" params={{ id }}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Family details
          </Link>
        </Button>
        <Button onClick={handlePrint} style={{ background: "var(--gradient-vibes)" }} size="sm">
          <Printer className="w-4 h-4 mr-1" /> Print Invoice
        </Button>
      </div>

      {/* Invoice Sheet */}
      <div className="p-8 border rounded-xl shadow-sm bg-white space-y-8 relative overflow-hidden">
        {/* Top Watermark/Gradient */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-orange-500 via-pink-500 to-purple-600" />

        {/* Invoice Header */}
        <div className="flex justify-between items-start gap-4 flex-wrap pb-6 border-b">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                style={{ background: "var(--gradient-vibes)" }}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-pink-500 to-purple-600">
                VIBES STUDIO
              </span>
            </div>
            <div className="text-xs text-muted-foreground font-medium max-w-xs leading-relaxed">
              Premium Dance Training Center<br />
              Metro Pillar 124, Jubilee Hills Road,<br />
              Hyderabad, Telangana - 500033
            </div>
          </div>

          <div className="text-right space-y-1">
            <h1 className="text-2xl font-black text-foreground tracking-tight uppercase">Family Invoice</h1>
            <div className="text-xs text-muted-foreground">
              <span className="font-semibold block">Invoice #: {invoiceNumber}</span>
              <span className="block">Date: {todayStr}</span>
              <span className="block">Billing Month: {monthLabel(selectedMonth)}</span>
            </div>
            <Badge variant={invoiceData.totalDue === 0 ? "secondary" : "destructive"} className={invoiceData.totalDue === 0 ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 mt-1" : "mt-1"}>
              {invoiceData.totalDue === 0 ? "Paid In Full" : "Payment Due"}
            </Badge>
          </div>
        </div>

        {/* Billing Address / Contacts Info */}
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="space-y-1 border-r pr-4">
            <span className="text-xs text-muted-foreground uppercase font-bold tracking-wide block">Bill To</span>
            <div className="font-bold text-sm text-foreground">{family.name}</div>
            <div className="text-muted-foreground flex items-center gap-1.5 mt-1">
              <Phone className="w-3.5 h-3.5 text-muted-foreground/75" />
              <span>{family.parent_phone || "—"}</span>
            </div>
            <div className="text-muted-foreground flex items-center gap-1.5">
              <span>{family.parent_email || "—"}</span>
            </div>
          </div>

          <div className="space-y-1 pl-4">
            <span className="text-xs text-muted-foreground uppercase font-bold tracking-wide block">Studio Contact</span>
            <div className="font-bold text-foreground">VIBES STUDIO Accounts</div>
            <div className="text-muted-foreground flex items-center gap-1.5 mt-1">
              <Phone className="w-3.5 h-3.5 text-primary" />
              <span>+91 9490267816</span>
            </div>
            <div className="text-muted-foreground flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-primary" />
              <a href="https://maps.app.goo.gl/KsSVzf8koTTx4d6UA" target="_blank" rel="noopener noreferrer" className="hover:underline">
                View Maps Location
              </a>
            </div>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="space-y-2">
          <h3 className="font-bold text-xs uppercase tracking-wide text-muted-foreground">Dues Breakdown</h3>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 font-semibold text-muted-foreground uppercase border-b text-[10px]">
                <tr>
                  <th className="p-3">Sibling Name</th>
                  <th className="p-3">Dance style / Batch</th>
                  <th className="p-3 text-right">Base Rate</th>
                  <th className="p-3 text-right">Sibling Discount</th>
                  <th className="p-3 text-right">Paid Amt</th>
                  <th className="p-3 text-right">Due Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoiceData.items.map((item) => {
                  const discountAmount = item.baseFee - item.discountedFee;
                  return (
                    <tr key={item.student.id} className="hover:bg-muted/5">
                      <td className="p-3 font-semibold text-foreground">{item.student.name}</td>
                      <td className="p-3 text-muted-foreground">{item.student.batch || "—"}</td>
                      <td className="p-3 text-right font-mono">{formatINR(item.baseFee)}</td>
                      <td className="p-3 text-right font-mono text-destructive">
                        {discountAmount > 0 ? `-${formatINR(discountAmount)}` : "—"}
                      </td>
                      <td className="p-3 text-right font-mono text-emerald-600 font-semibold">
                        {item.paidAmt > 0 ? formatINR(item.paidAmt) : "—"}
                      </td>
                      <td className="p-3 text-right font-mono text-rose-500 font-bold">
                        {item.dueAmt > 0 ? formatINR(item.dueAmt) : "✓"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Billing Summary Blocks */}
        <div className="grid md:grid-cols-2 gap-6 pt-4 border-t">
          {/* Bank Account Details */}
          <Card className="p-4 bg-muted/20 border text-xs space-y-2">
            <div className="font-bold flex items-center gap-1.5 border-b pb-1 text-foreground">
              <CreditCard className="w-4 h-4 text-primary" /> Bank Transfer & UPI Details
            </div>
            <div className="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1 font-medium text-muted-foreground">
              <span>Bank Name:</span>
              <span className="text-foreground">HDFC Bank Ltd</span>
              <span>A/c Name:</span>
              <span className="text-foreground">VIBES STUDIO</span>
              <span>A/c No:</span>
              <span className="text-foreground font-mono">50200084729104</span>
              <span>IFSC Code:</span>
              <span className="text-foreground font-mono">HDFC0001204</span>
              <span>UPI ID:</span>
              <span className="text-foreground font-mono font-bold">vibesstudio@upi</span>
            </div>
          </Card>

          {/* Invoice Summary Totals */}
          <div className="flex flex-col justify-end items-end space-y-1.5 text-xs">
            <div className="grid grid-cols-[140px_100px] gap-2 text-right">
              <span className="text-muted-foreground">Subtotal Base Fees:</span>
              <span className="font-mono">{formatINR(invoiceData.totalBase)}</span>
            </div>
            {invoiceData.totalBase - invoiceData.totalDiscounted > 0 && (
              <div className="grid grid-cols-[140px_100px] gap-2 text-right text-destructive">
                <span className="text-muted-foreground text-destructive">Total Sibling Discount:</span>
                <span className="font-mono">-{formatINR(invoiceData.totalBase - invoiceData.totalDiscounted)}</span>
              </div>
            )}
            <div className="grid grid-cols-[140px_100px] gap-2 text-right border-t pt-1 font-bold">
              <span>Total Sibling Fees:</span>
              <span className="font-mono">{formatINR(invoiceData.totalDiscounted)}</span>
            </div>
            <div className="grid grid-cols-[140px_100px] gap-2 text-right text-emerald-600 font-semibold">
              <span>Total Amount Paid:</span>
              <span className="font-mono">{formatINR(invoiceData.totalPaid)}</span>
            </div>
            <div className="grid grid-cols-[140px_100px] gap-2 text-right border-t border-t-2 pt-1.5 text-base font-extrabold text-foreground bg-secondary/20 p-2 rounded">
              <span>Balance Due:</span>
              <span className="font-mono text-rose-600 text-lg">{formatINR(invoiceData.totalDue)}</span>
            </div>
          </div>
        </div>

        {/* Note Footer */}
        <div className="border-t pt-6 text-center space-y-2">
          <p className="text-sm font-bold text-foreground italic">Dance is the language of the soul. Keep expressing! 💃🕺</p>
          <div className="text-[10px] text-muted-foreground max-w-md mx-auto leading-normal">
            Thank you for being a part of VIBES STUDIO! Please clear pending dues on or before the 10th of every month. Fees once paid are non-refundable and non-transferable.
          </div>
        </div>
      </div>
    </div>
  );
}
