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

function formatPDFINR(n: number) {
  const formatted = formatINR(n);
  const numericPart = formatted.replace(/[^\d,.-]/g, "").trim();
  return `Rs. ${numericPart}`;
}

function buildReceiptDoc(bill: Bill, studentName?: string) {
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
  doc.text(formatPDFINR(Number(bill.amount)), w - 30, endY + 28, { align: "right" });

  doc.setTextColor(120);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Thank you for being part of VIBES STUDIO!", w / 2, endY + 70, { align: "center" });
  return doc;
}

export function downloadReceiptPDF(bill: Bill, studentName?: string) {
  const doc = buildReceiptDoc(bill, studentName);
  doc.save(`receipt-${(studentName || "student").replace(/\s+/g, "_")}-${bill.bill_month}.pdf`);
}

export function getReceiptPDFDataUrl(bill: Bill, studentName?: string) {
  const doc = buildReceiptDoc(bill, studentName);
  return doc.output("datauristring");
}

export function getReceiptPDFBlob(bill: Bill, studentName?: string): Blob {
  const doc = buildReceiptDoc(bill, studentName);
  return doc.output("blob");
}

export function downloadBillsCSV(rows: Bill[], filename = "vibes-bills.csv") {
  const lines: string[] = [];
  lines.push("VIBES STUDIO — Bills Export");
  lines.push("");
  lines.push("Student,Batch,Bill Month,Payment Date,Payment Mode,Amount (INR),Notes");
  let total = 0;
  for (const b of rows) {
    const name = (b.students?.name || "").replace(/,/g, " ");
    const batch = (b.students?.batch || "").replace(/,/g, " ");
    const notes = (b.notes || "").replace(/[,\n\r]/g, " ");
    total += Number(b.amount);
    lines.push(`${name},${batch},${monthLabel(b.bill_month)},${b.payment_date},${b.payment_mode},${Number(b.amount)},${notes}`);
  }
  lines.push("");
  lines.push(`Total,,,,,${total},`);
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadDuesCSV(
  rows: {
    student: { name?: string | null; batch?: string | null; phone?: string | null; monthly_fee?: number };
    unpaidCount: number;
    unpaidAmount: number;
    months: { month: string; paid: boolean }[];
  }[],
  filterSummary: string,
  filename = "vibes-dues.csv"
) {
  const lines: string[] = [];
  lines.push("VIBES STUDIO — Dues Export");
  lines.push(`Filters,${(filterSummary || "All dues").replace(/,/g, " ")}`);
  lines.push(`Generated,${new Date().toLocaleString()}`);
  lines.push("");
  lines.push("Student,Batch,Phone,Monthly Fee,Unpaid Months,Amount Due (INR),Unpaid Month List");
  let total = 0;
  for (const r of rows) {
    const name = (r.student.name || "").replace(/,/g, " ");
    const batch = (r.student.batch || "").replace(/,/g, " ");
    const phone = (r.student.phone || "").replace(/,/g, " ");
    const fee = Number(r.student.monthly_fee) || 0;
    const unpaidList = r.months.filter((m) => !m.paid).map((m) => monthLabel(m.month)).join(" | ");
    total += r.unpaidAmount;
    lines.push(`${name},${batch},${phone},${fee},${r.unpaidCount},${r.unpaidAmount},${unpaidList}`);
  }
  lines.push("");
  lines.push(`Total,,,,,${total},`);
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBillsPDF(rows: Bill[], filterSummary: string, filename = "vibes-bills.pdf") {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(255, 107, 53);
  doc.rect(0, 0, w, 60, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("VIBES STUDIO — Bills Report", w / 2, 38, { align: "center" });

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 40, 80);
  if (filterSummary) doc.text(`Filters: ${filterSummary}`, 40, 96);

  const total = rows.reduce((s, b) => s + Number(b.amount), 0);
  doc.setFont("helvetica", "bold");
  doc.text(`Total: ${formatPDFINR(total)}  ·  ${rows.length} bills`, w - 40, 80, { align: "right" });

  autoTable(doc, {
    startY: 110,
    head: [["Student", "Month", "Paid On", "Mode", "Amount"]],
    body: rows.map((b) => [
      b.students?.name || "—",
      monthLabel(b.bill_month),
      b.payment_date,
      b.payment_mode,
      formatPDFINR(Number(b.amount)),
    ]),
    headStyles: { fillColor: [247, 147, 30] },
    styles: { fontSize: 10 },
  });

  doc.save(filename);
}

export function downloadDuesPDF(
  rows: {
    student: { name?: string | null; batch?: string | null; phone?: string | null; monthly_fee?: number };
    unpaidCount: number;
    unpaidAmount: number;
    months: { month: string; paid: boolean }[];
  }[],
  filterSummary: string,
  filename = "vibes-dues-reminders.pdf"
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(232, 67, 147);
  doc.rect(0, 0, w, 60, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("VIBES STUDIO — Unpaid Dues Reminders", w / 2, 38, { align: "center" });

  doc.setTextColor(20, 20, 20);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 40, 80);
  if (filterSummary) doc.text(`Filters: ${filterSummary}`, 40, 96);

  const total = rows.reduce((s, r) => s + r.unpaidAmount, 0);
  const months = rows.reduce((s, r) => s + r.unpaidCount, 0);
  doc.setFont("helvetica", "bold");
  doc.text(
    `Total Due: ${formatINR(total)}  ·  ${rows.length} students  ·  ${months} unpaid months`,
    w - 40, 80, { align: "right" }
  );

  autoTable(doc, {
    startY: 110,
    head: [["Student", "Batch", "Phone", "Unpaid", "Amount Due", "Months"]],
    body: rows.map((r) => [
      r.student.name || "—",
      r.student.batch || "—",
      r.student.phone || "—",
      String(r.unpaidCount),
      formatINR(r.unpaidAmount),
      r.months.filter((m) => !m.paid).map((m) => monthLabel(m.month)).join(", ") || "—",
    ]),
    headStyles: { fillColor: [232, 67, 147] },
    styles: { fontSize: 9, cellPadding: 4 },
    columnStyles: { 4: { halign: "right" }, 3: { halign: "right" } },
  });

  doc.save(filename);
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
  doc.text(`Year Total: ${formatPDFINR(yearTotal)}`, w - 40, 84, { align: "right" });

  autoTable(doc, {
    startY: 100,
    head: [["Month", "Total"]],
    body: monthly.map((m) => [monthLabel(m.month), formatPDFINR(m.total)]),
    headStyles: { fillColor: [247, 147, 30] },
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 20,
    head: [["Payment Mode", "Total"]],
    body: byMode.map((m) => [m.mode, formatPDFINR(m.total)]),
    headStyles: { fillColor: [108, 92, 231] },
  });

  doc.save(`vibes-income-${new Date().getFullYear()}.pdf`);
}