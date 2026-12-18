import type { RecentFicha } from "@/lib/history/types";

/**
 * «Abriste hace poco» (FIL-IDEA44 step 2): the person's last opened fichas from `OpenedFicha`.
 * Skeleton: empty until step 2 records and reads them, so the row stays hidden.
 */
export const getRecentFichas = async (userId: string): Promise<RecentFicha[]> => {
  void userId;
  return [];
};
