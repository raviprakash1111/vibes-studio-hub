import { toast } from "sonner";
import { formatINR, monthLabel } from "./format";
import { getReceiptPDFBlob } from "./pdf";

type BillLike = {
  id: string;
  bill_month: string;
  amount: number;
  payment_date: string;
  payment_mode: string;
  students?: { name?: string; batch?: string } | null;
};

export function receiptLink(bill: { id: string }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/receipts/${bill.id}`;
}

export function receiptSummary(bill: BillLike) {
  const name = bill.students?.name ?? "Student";
  return (
    `💃🕺 VIBES STUDIO — Payment Received!\n\n` +
    `Dear ${name}, thank you so much for your fee payment. We are incredibly grateful to have you dancing with us! 🙏✨\n\n` +
    `--- Receipt Details ---\n` +
    `Student: ${name}\n` +
    `Month: ${monthLabel(bill.bill_month)}\n` +
    `Amount Paid: ${formatINR(Number(bill.amount))}\n` +
    `Payment Date: ${bill.payment_date}\n` +
    `Payment Mode: ${bill.payment_mode}\n` +
    `Receipt ID: ${String(bill.id).slice(0, 8).toUpperCase()}\n` +
    `---------------------\n\n` +
    `📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n` +
    `📞 Contact: 9490267816`
  );
}

export async function copyReceiptLink(bill: { id: string }) {
  try {
    await navigator.clipboard.writeText(receiptLink(bill));
    toast.success("Receipt link copied");
  } catch {
    toast.error("Could not copy");
  }
}

export function emailReceipt(bill: BillLike) {
  const subject = encodeURIComponent(
    `VIBES STUDIO Receipt — ${bill.students?.name ?? ""} (${monthLabel(bill.bill_month)})`
  );
  const body = encodeURIComponent(
    `${receiptSummary(bill)}\n\nView online: ${receiptLink(bill)}`
  );
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}

export function whatsappReceipt(bill: BillLike) {
  const phone = String((bill as any).students?.phone || "").replace(/\D/g, "");
  const text =
    `${receiptSummary(bill)}\n\nView online: ${receiptLink(bill)}`;
  const url = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank");
}

export async function shareReceipt(bill: BillLike) {
  const name = bill.students?.name ?? "student";
  const filename = `receipt-${String(name).replace(/\s+/g, "_")}-${bill.bill_month}.pdf`;
  const text = `${receiptSummary(bill)}\n\nView online: ${receiptLink(bill)}`;
  try {
    const blob = getReceiptPDFBlob(bill as any, bill.students?.name);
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