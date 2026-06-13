import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
import { ChevronLeft, Plus, Trash2, Pencil, MessageCircle, FileText, UserPlus, UserMinus, CreditCard, Sparkles } from "lucide-react";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";
import { computeDues } from "@/lib/dues";
import { toast } from "sonner";
import { useStudents } from "@/hooks/useStudents";
import { useBills } from "@/hooks/useBills";
import { QK } from "@/lib/queryKeys";

export const Route = createFileRoute("/families/$id")({
  component: FamilyDetailPage,
  head: () => ({ meta: [{ title: "Family Details — VIBES STUDIO" }] }),
});

function FamilyDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [selectedMonth, setSelectedMonth] = useState(currentMonth());
  const [editing, setEditing] = useState(false);
  const [linkingStudentId, setLinkingStudentId] = useState("");

  // Edit form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [discountType, setDiscountType] = useState("percentage");
  const [discountValue, setDiscountValue] = useState(0);

  // Queries
  const { data: family, isLoading: isFamilyLoading } = useQuery({
    queryKey: ["family", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("families").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (data) {
        setName(data.name);
        setPhone(data.parent_phone || "");
        setEmail(data.parent_email || "");
        setDiscountType(data.discount_type);
        setDiscountValue(data.discount_value);
      }
      return data;
    },
  });

  const { data: students = [], isLoading: isStudentsLoading } = useStudents();
  const { data: bills = [], isLoading: isBillsLoading } = useBills();

  // Filter linked siblings and eligible unlinked students
  const siblings = useMemo(() => {
    return students.filter((s) => s.family_id === id);
  }, [students, id]);

  const unlinkedStudents = useMemo(() => {
    return students.filter((s) => !s.family_id);
  }, [students]);

  // Mutations
  const updateFamily = useMutation({
    mutationFn: async (updated: any) => {
      const { error } = await supabase.from("families").update(updated).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.family(id) });
      qc.invalidateQueries({ queryKey: QK.families });
      qc.invalidateQueries({ queryKey: QK.students });
      toast.success("Family settings updated!");
      setEditing(false);
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to update family"),
  });

  const deleteFamily = useMutation({
    mutationFn: async () => {
      // Clean student associations (SQLite FK constraint ON DELETE SET NULL handles this, but let's be explicit)
      const { error } = await supabase.from("families").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.families });
      qc.invalidateQueries({ queryKey: QK.students });
      toast.success("Family group deleted");
      navigate({ to: "/families" });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to delete family group"),
  });

  const linkStudent = useMutation({
    mutationFn: async (studentId: string) => {
      const { error } = await supabase.from("students").update({ family_id: id }).eq("id", studentId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.students });
      toast.success("Student linked to family successfully!");
      setLinkingStudentId("");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to link student"),
  });

  const unlinkStudent = useMutation({
    mutationFn: async (studentId: string) => {
      const { error } = await supabase.from("students").update({ family_id: null }).eq("id", studentId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.students });
      toast.success("Student unlinked from family");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to unlink student"),
  });

  // Calculate invoice breakdowns for the selected month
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

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    updateFamily.mutate({
      name: name.trim(),
      parent_phone: phone.trim() || null,
      parent_email: email.trim() || null,
      discount_type: discountType,
      discount_value: Number(discountValue) || 0,
    });
  };

  const handleShareWhatsApp = () => {
    if (!family) return;
    const reportUrl = `${window.location.origin}/families/${id}/invoice-print?month=${selectedMonth}`;
    const formattedMonth = monthLabel(selectedMonth);

    let itemsText = "";
    invoiceData.items.forEach((item) => {
      const discountText =
        family.discount_value > 0
          ? `(${family.discount_type === "percentage" ? `${family.discount_value}%` : `₹${family.discount_value}`} Sibling Disc -> ₹${item.discountedFee})`
          : "";
      itemsText += `• ${item.student.name}: Fee ₹${item.baseFee} ${discountText} - Paid: ₹${item.paidAmt} - Due: ₹${item.dueAmt}\n`;
    });

    const text =
      `👪 *VIBES STUDIO - Sibling Dues Summary* 👪\n\n` +
      `Dear Parent,\n` +
      `Here is the unified family invoice summary for the *${family.name}* for the month of *${formattedMonth}*:\n\n` +
      `*Sibling Breakdown:*\n${itemsText}\n` +
      `💰 *Total Family Amount Due:* *${formatINR(invoiceData.totalDue)}*\n\n` +
      `🔗 *View / Print Detailed Sibling Invoice:* ${reportUrl}\n\n` +
      `Thank you so much! ✨💃\n` +
      `📍 VIBES STUDIO\n` +
      `📞 Contact: 9490267816`;

    navigator.clipboard.writeText(text).then(() => {
      toast.success("Family invoice copied to clipboard!");
    });

    const parentPhone = String(family.parent_phone || "").replace(/\D/g, "");
    const url = parentPhone
      ? `https://wa.me/${parentPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  if (isFamilyLoading || isStudentsLoading || isBillsLoading) {
    return <div className="p-8 text-muted-foreground">Loading family details...</div>;
  }

  if (!family) {
    return <div className="p-8 text-muted-foreground">Family group not found.</div>;
  }

  return (
    <div className="space-y-6">
      <Link to="/families" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-4 h-4" /> Back to families
      </Link>

      {/* Header Panel */}
      <div className="flex justify-between items-start gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{family.name}</h1>
          <p className="text-sm text-muted-foreground">
            Parent Contact: {family.parent_phone || "no phone"} · {siblings.length} sibling{siblings.length !== 1 ? "s" : ""} linked
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEditing(!editing)}>
            <Pencil className="w-4 h-4 mr-1" /> Edit Settings
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive border-destructive/20 hover:bg-destructive/5">
                <Trash2 className="w-4 h-4 mr-1" /> Delete Group
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Family Group?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will delete the family parent group. Linked student accounts will NOT be deleted, but they will be unlinked and their sibling discounts will no longer apply.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => deleteFamily.mutate()} className="bg-destructive text-destructive-foreground hover:bg-destructive/95">
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {editing && (
        <Card className="p-5 border border-primary/20 bg-primary/5 max-w-xl">
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <h3 className="font-bold text-base">Edit Family Group Settings</h3>
            <div className="grid gap-3 text-sm">
              <div>
                <Label htmlFor="edit-name" className="mb-1 block">Family Name / Parent Name</Label>
                <Input
                  id="edit-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="edit-phone" className="mb-1 block">Parent Phone</Label>
                  <Input
                    id="edit-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="edit-email" className="mb-1 block">Parent Email</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t pt-3 mt-1">
                <div>
                  <Label htmlFor="edit-disc-type" className="mb-1 block">Sibling Discount Type</Label>
                  <Select value={discountType} onValueChange={setDiscountType}>
                    <SelectTrigger id="edit-disc-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage (%)</SelectItem>
                      <SelectItem value="flat">Flat Value (₹)</SelectItem>
                      <SelectItem value="none">No Discount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="edit-disc-val" className="mb-1 block">Discount Value</Label>
                  <Input
                    id="edit-disc-val"
                    type="number"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value || 0))}
                    disabled={discountType === "none"}
                    min={0}
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={updateFamily.isPending} style={{ background: "var(--gradient-vibes)" }}>
                {updateFamily.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Sibling Management & Link Section */}
      <div className="grid md:grid-cols-3 gap-6">
        <Card className="p-5 md:col-span-1 space-y-4 h-fit border">
          <div className="flex justify-between items-center pb-2 border-b">
            <h2 className="font-bold text-md">Linked Siblings ({siblings.length})</h2>
          </div>

          {siblings.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4 text-center">
              No sibling students linked to this parent group yet.
            </div>
          ) : (
            <div className="space-y-3">
              {siblings.map((sibling) => (
                <div key={sibling.id} className="flex items-center justify-between gap-3 p-2 border rounded-lg bg-muted/20">
                  <div className="min-w-0">
                    <Link to="/students/$id" params={{ id: sibling.id }} className="font-semibold text-sm hover:underline block truncate text-primary">
                      {sibling.name}
                    </Link>
                    <span className="text-xs text-muted-foreground block">{sibling.batch || "—"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold">{formatINR(Number(sibling.monthly_fee))}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 h-7 w-7"
                      title="Unlink Sibling"
                      onClick={() => unlinkStudent.mutate(sibling.id)}
                    >
                      <UserMinus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Student Link Selector */}
          <div className="border-t pt-4 space-y-2.5">
            <Label className="text-xs font-semibold uppercase text-muted-foreground block">Link a student to group</Label>
            <div className="flex gap-2">
              <Select value={linkingStudentId} onValueChange={setLinkingStudentId}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Select unlinked student..." />
                </SelectTrigger>
                <SelectContent>
                  {unlinkedStudents.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({s.batch || "no batch"})
                    </SelectItem>
                  ))}
                  {unlinkedStudents.length === 0 && (
                    <SelectItem value="none" disabled>No unlinked students</SelectItem>
                  )}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={!linkingStudentId || linkingStudentId === "none"}
                onClick={() => linkStudent.mutate(linkingStudentId)}
                style={{ background: "var(--gradient-vibes)" }}
              >
                <UserPlus className="w-4 h-4 mr-1" /> Link
              </Button>
            </div>
          </div>
        </Card>

        {/* Sibling Invoicing Panel */}
        <Card className="p-5 md:col-span-2 space-y-4 border">
          <div className="flex justify-between items-center flex-wrap gap-3 pb-2 border-b">
            <div>
              <h2 className="font-bold text-md flex items-center gap-1.5">
                <FileText className="w-5 h-5 text-primary" /> Unified Sibling Invoice
              </h2>
              <p className="text-xs text-muted-foreground">Select a month to check dues and record family collections.</p>
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="invoice-month" className="text-xs font-semibold sr-only">Billing Month</Label>
              <Input
                id="invoice-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-40 text-xs"
              />
            </div>
          </div>

          {siblings.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              Link siblings to this group to check monthly dues and invoices.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Sibling Invoice Dues Table */}
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/40 font-semibold text-muted-foreground text-xs uppercase border-b">
                    <tr>
                      <th className="p-3">Sibling Name</th>
                      <th className="p-3 text-right">Base Fee</th>
                      <th className="p-3 text-right">Sibling Disc</th>
                      <th className="p-3 text-right">Final Fee</th>
                      <th className="p-3 text-right">Paid</th>
                      <th className="p-3 text-right">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {invoiceData.items.map((item) => {
                      const discountAmount = item.baseFee - item.discountedFee;
                      return (
                        <tr key={item.student.id} className="hover:bg-muted/5">
                          <td className="p-3 font-medium text-foreground">{item.student.name}</td>
                          <td className="p-3 text-right font-mono">{formatINR(item.baseFee)}</td>
                          <td className="p-3 text-right font-mono text-destructive">
                            {discountAmount > 0 ? `-${formatINR(discountAmount)}` : "—"}
                          </td>
                          <td className="p-3 text-right font-mono font-bold">{formatINR(item.discountedFee)}</td>
                          <td className="p-3 text-right font-mono text-emerald-600 font-semibold">
                            {item.paidAmt > 0 ? formatINR(item.paidAmt) : "—"}
                          </td>
                          <td className="p-3 text-right font-mono text-rose-500 font-bold">
                            {item.dueAmt > 0 ? formatINR(item.dueAmt) : "✓"}
                          </td>
                        </tr>
                      );
                    })}
                    {/* Total Row */}
                    <tr className="bg-muted/10 font-bold border-t border-t-2">
                      <td className="p-3">Total</td>
                      <td className="p-3 text-right font-mono">{formatINR(invoiceData.totalBase)}</td>
                      <td className="p-3 text-right font-mono text-destructive">
                        {invoiceData.totalBase - invoiceData.totalDiscounted > 0
                          ? `-${formatINR(invoiceData.totalBase - invoiceData.totalDiscounted)}`
                          : "—"}
                      </td>
                      <td className="p-3 text-right font-mono font-extrabold">{formatINR(invoiceData.totalDiscounted)}</td>
                      <td className="p-3 text-right font-mono text-emerald-700">{formatINR(invoiceData.totalPaid)}</td>
                      <td className="p-3 text-right font-mono text-rose-600 text-base">{formatINR(invoiceData.totalDue)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 justify-end flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShareWhatsApp}
                  className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <MessageCircle className="w-4 h-4 mr-1" /> WhatsApp Invoice
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/families/${id}/invoice-print`} search={{ month: selectedMonth }} target="_blank">
                    <FileText className="w-4 h-4 mr-1" /> Print Invoice
                  </Link>
                </Button>
                {invoiceData.totalDue > 0 && (
                  <RecordCombinedPaymentDialog
                    familyId={id}
                    familyName={family.name}
                    selectedMonth={selectedMonth}
                    dueItems={invoiceData.items.filter((item) => item.dueAmt > 0)}
                  />
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function RecordCombinedPaymentDialog({
  familyId,
  familyName,
  selectedMonth,
  dueItems,
}: {
  familyId: string;
  familyName: string;
  selectedMonth: string;
  dueItems: { student: any; baseFee: number; discountedFee: number; paidAmt: number; dueAmt: number }[];
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Tracks amounts to pay per sibling
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    dueItems.forEach((item) => {
      initial[item.student.id] = item.dueAmt;
    });
    return initial;
  });

  // Tracks checkboxes for siblings being paid for
  const [selectedSiblings, setSelectedSiblings] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    dueItems.forEach((item) => {
      initial[item.student.id] = true;
    });
    return initial;
  });

  const handleCheckboxChange = (studentId: string, checked: boolean) => {
    setSelectedSiblings((prev) => ({ ...prev, [studentId]: checked }));
  };

  const handleAmountChange = (studentId: string, amt: number) => {
    setPaymentAmounts((prev) => ({ ...prev, [studentId]: amt }));
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const recordsToInsert = dueItems
        .filter((item) => selectedSiblings[item.student.id] && paymentAmounts[item.student.id] > 0)
        .map((item) => ({
          student_id: item.student.id,
          bill_month: selectedMonth,
          amount: paymentAmounts[item.student.id],
          payment_date: paymentDate,
          payment_mode: paymentMode,
          notes: notes.trim() ? `${notes.trim()} (Combined Family Payment)` : "Combined Family Payment",
        }));

      if (recordsToInsert.length === 0) {
        toast.error("Please select at least one student with a payment amount greater than 0");
        setSaving(false);
        return;
      }

      // Insert all bills sequentially
      for (const rec of recordsToInsert) {
        const { error } = await supabase.from("bills").insert(rec);
        if (error) throw error;
      }

      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success("Payments recorded successfully!");
      setOpen(false);
      setNotes("");
    } catch (err: any) {
      toast.error(err.message || "Failed to record payments");
    } finally {
      setSaving(false);
    }
  };

  const totalPayment = dueItems
    .filter((item) => selectedSiblings[item.student.id])
    .reduce((sum, item) => sum + (paymentAmounts[item.student.id] || 0), 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button style={{ background: "var(--gradient-vibes)" }} size="sm">
          <CreditCard className="w-4 h-4 mr-1" /> Record Combined Payment
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form onSubmit={handlePaySubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record Family Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="bg-muted/30 p-2.5 rounded-lg border">
              <span className="text-xs text-muted-foreground block uppercase font-semibold">Billing Month</span>
              <span className="font-bold text-sm text-foreground">{monthLabel(selectedMonth)}</span>
            </div>

            <div className="space-y-2 border-t pt-3">
              <Label className="text-xs font-bold uppercase text-muted-foreground block mb-1">Select Siblings & Enter Amounts</Label>
              {dueItems.map((item) => (
                <div key={item.student.id} className="flex items-center justify-between gap-3 py-1.5 border-b last:border-b-0">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <input
                      type="checkbox"
                      id={`chk-${item.student.id}`}
                      checked={!!selectedSiblings[item.student.id]}
                      onChange={(e) => handleCheckboxChange(item.student.id, e.target.checked)}
                      className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                    />
                    <label htmlFor={`chk-${item.student.id}`} className="font-medium text-xs truncate cursor-pointer block text-foreground">
                      {item.student.name}
                    </label>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-rose-500 font-semibold font-mono">due {formatINR(item.dueAmt)}</span>
                    <Input
                      type="number"
                      value={paymentAmounts[item.student.id] ?? 0}
                      onChange={(e) => handleAmountChange(item.student.id, Number(e.target.value || 0))}
                      disabled={!selectedSiblings[item.student.id]}
                      className="w-24 text-right text-xs h-8"
                      min={0}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 border-t pt-3">
              <div>
                <Label htmlFor="pay-date" className="mb-1 block">Payment Date</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="pay-mode" className="mb-1 block">Payment Mode</Label>
                <Select value={paymentMode} onValueChange={setPaymentMode}>
                  <SelectTrigger id="pay-mode" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="pay-notes" className="mb-1 block">Notes</Label>
              <Textarea
                id="pay-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. UPI transfer by mother"
                rows={2}
              />
            </div>

            <div className="border-t pt-3 flex justify-between items-center font-bold text-sm bg-muted/10 p-2 rounded">
              <span>Total Payment Amount:</span>
              <span className="text-primary text-base font-extrabold">{formatINR(totalPayment)}</span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || totalPayment <= 0} style={{ background: "var(--gradient-vibes)" }}>
              {saving ? "Saving..." : "Record Payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
