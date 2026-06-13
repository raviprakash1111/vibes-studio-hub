import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { QK } from "@/lib/queryKeys";

/**
 * Shared hook — fetches all students with full fields.
 * 30s staleTime prevents redundant re-fetches when navigating between pages.
 */
export function useStudents() {
  return useQuery({
    queryKey: QK.students,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

/**
 * Shared hook — fetches students with family join (for dues calculations).
 */
export function useStudentsWithFamily() {
  return useQuery({
    queryKey: [...QK.students, "with-family"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("*, families(id, name, discount_type, discount_value)")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}
