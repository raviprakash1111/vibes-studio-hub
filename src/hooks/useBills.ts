import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { QK } from "@/lib/queryKeys";

/**
 * Shared hook — fetches all bills with student join.
 * Used in bills list, analytics, dues, and family pages.
 */
export function useBills() {
  return useQuery({
    queryKey: QK.bills,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bills")
        .select("*, students(name, batch, phone)")
        .order("payment_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

/**
 * Shared hook — fetches lightweight bills (no join) for dues/summary calculations.
 */
export function useBillsSlim() {
  return useQuery({
    queryKey: [...QK.bills, "slim"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bills")
        .select("student_id, bill_month, amount");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}
