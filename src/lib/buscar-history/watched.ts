import type { RecentWatch } from "@/lib/buscar-history/types";

/**
 * «Lo último que viste» (FIL-IDEA44 step 4): the newest Diario entries of the person.
 * Skeleton: empty until step 4 reads them, so the row stays hidden.
 */
export const getRecentWatched = async (userId: string): Promise<RecentWatch[]> => {
  void userId;
  return [];
};
