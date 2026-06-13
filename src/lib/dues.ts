import { currentMonth } from "./format";

/** Returns array of "YYYY-MM" months from joining (inclusive) to end (inclusive). */
export function monthsBetween(joiningDate: string, end: string): string[] {
  if (!joiningDate) return [];
  const [jy, jm] = joiningDate.slice(0, 7).split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  if (!jy || !jm || !ey || !em) return [];
  const out: string[] = [];
  let y = jy, m = jm;
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

export type MonthStatus = { month: string; paid: boolean; amount: number };

/**
 * Compute per-month paid/due status for a student.
 * - Spans from joining_date to current month (active) or last bill month (stopped).
 * - A month is "paid" if total bills for that bill_month >= monthly_fee (or any bill if fee=0).
 */
export function computeDues(
  student: {
    joining_date: string;
    status: string;
    monthly_fee: number;
    families?: { discount_type?: string; discount_value?: number } | null;
  },
  bills: { bill_month: string; amount: number }[]
): { months: MonthStatus[]; unpaidCount: number; unpaidAmount: number } {
  const baseFee = Number(student.monthly_fee) || 0;
  let fee = baseFee;

  if (student.families) {
    const { discount_type, discount_value } = student.families;
    if (discount_type === "percentage" && discount_value) {
      fee = Math.max(0, baseFee * (1 - Number(discount_value) / 100));
    } else if (discount_type === "flat" && discount_value) {
      fee = Math.max(0, baseFee - Number(discount_value));
    }
  }

  const paidByMonth = new Map<string, number>();
  for (const b of bills) {
    paidByMonth.set(b.bill_month, (paidByMonth.get(b.bill_month) || 0) + Number(b.amount));
  }
  let end = currentMonth();
  if (student.status !== "continuing") {
    const billMonths = bills.map((b) => b.bill_month).sort();
    end = billMonths[billMonths.length - 1] || student.joining_date.slice(0, 7);
  }
  const all = monthsBetween(student.joining_date, end);
  const months: MonthStatus[] = all.map((m) => {
    const amt = paidByMonth.get(m) || 0;
    const paid = fee > 0 ? amt >= fee : amt > 0;
    return { month: m, paid, amount: amt };
  });
  const unpaid = months.filter((m) => !m.paid);
  return {
    months,
    unpaidCount: unpaid.length,
    unpaidAmount: unpaid.reduce((s, m) => s + Math.max(0, fee - m.amount), 0),
  };
}