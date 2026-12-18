import type { RecentPerson } from "@/lib/buscar-history/types";

/**
 * «Personas que viste» (FIL-IDEA44 step 3): the person's last opened people from `OpenedPerson`.
 * Skeleton: empty until step 3 records and reads them, so the row stays hidden.
 */
export const getRecentPeople = async (userId: string): Promise<RecentPerson[]> => {
  void userId;
  return [];
};
