import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatINR, monthLabel } from "./format";

type Bill = {
  id: string;
  bill_month: string;
  amount: number;
  payment_date: string;
  payment_mode: string;
  notes?: string | null;
  students?: { name?: string; batch?: string } | null;
};

export function downloadReceiptPDF(bill: Bill, studentName?: string) {
  const doc = new jsPDF({ unit: "pt", format: "a5" });
  const w = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(255, 107, 53);
  doc.rect(0, 0, w, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("VIBES STUDIO", w / 2, 32, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Payment Receipt", w / 2, 52, { align: "center" });

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(10);
  doc.text(`Receipt #: ${bill.id.slice(0, 8).toUpperCase()}`, 30, 100);
  doc.text(`Date: ${bill.payment_date}`, w - 30, 100, { align: "right" });

  const rows: [string, string][] = [
    ["Student", studentName || bill.students?.name || "—"],
    ["Batch", bill.students?.batch || "—"],
    ["Bill Month", monthLabel(bill.bill_month)],
    ["Payment Mode", bill.payment_mode],
    ["Notes", bill.notes || "—"],
  ];
  autoTable(doc, {
    startY: 120,
    head: [],
    body: rows,
    theme: "plain",
    styles: { fontSize: 11, cellPadding: 6 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 100 } },
  });

  const endY = (doc as any).lastAutoTable.finalY + 16;
  doc.setDrawColor(220);
  doc.line(30, endY, w - 30, endY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Amount Paid", 30, endY + 28);
  doc.setTextColor(232, 67, 147);
  doc.text(formatINR(Number(bill.amount)), w - 30, endY + 28, { align: "right" });

  doc.setTextColor(120);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Thank you for being part of VIBES STUDIO!", w / 2, endY + 70, { align: "center" });

  doc.save(`receipt-${(studentName || "student").replace(/\s+/g, "_")}-${bill.bill_month}.pdf`);
}

export function downloadIncomeCSV(
  monthly: { month: string; total: number }[],
  byMode: { mode: string; total: number }[],
  yearTotal: number
) {
  const lines: string[] = [];
  lines.push("VIBES STUDIO — Income Report");
  lines.push("");
  lines.push("Monthly Totals");
  lines.push("Month,Total (INR)");
  monthly.forEach((m) => lines.push(`${monthLabel(m.month)},${m.total}`));
  lines.push("");
  lines.push("By Payment Mode");
  lines.push("Mode,Total (INR)");
  byMode.forEach((m) => lines.push(`${m.mode},${m.total}`));
  lines.push("");
  lines.push(`Year Total,${yearTotal}`);

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vibes-income-${new Date().getFullYear()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadIncomePDF(
  monthly: { month: string; total: number }[],
  byMode: { mode: string; total: number }[],
  yearTotal: number
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(255, 107, 53);
  doc.rect(0, 0, w, 60, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("VIBES STUDIO — Income Report", w / 2, 38, { align: "center" });

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(11);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 40, 84);
  doc.setFont("helvetica", "bold");
  doc.text(`Year Total: ${formatINR(yearTotal)}`, w - 40, 84, { align: "right" });

  autoTable(doc, {
    startY: 100,
    head: [["Month", "Total"]],
    body: monthly.map((m) => [monthLabel(m.month), formatINR(m.total)]),
    headStyles: { fillColor: [247, 147, 30] },
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 20,
    head: [["Payment Mode", "Total"]],
    body: byMode.map((m) => [m.mode, formatINR(m.total)]),
    headStyles: { fillColor: [108, 92, 231] },
  });

  doc.save(`vibes-income-${new Date().getFullYear()}.pdf`);
}