import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { QK } from "@/lib/queryKeys";

/**
 * Shared hook — fetches all trainers ordered by name.
 */
export function useTrainers() {
  return useQuery({
    queryKey: QK.trainers,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("trainers")
        .select("*")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000, // trainers change infrequently — 60s
  });
}

/**
 * Shared hook — fetches only active trainers (for dropdowns).
 */
export function useActiveTrainers() {
  return useQuery({
    queryKey: QK.trainersActive,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("trainers")
        .select("*")
        .eq("status", "active");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });
}
