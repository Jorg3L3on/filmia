import { getRecentFichas } from "@/lib/buscar-history/fichas";
import { getRecentPeople } from "@/lib/buscar-history/people";
import { getRecentWatched } from "@/lib/buscar-history/watched";
import { EMPTY_BUSCAR_HISTORY, type BuscarHistory } from "@/lib/buscar-history/types";

/**
 * Buscar's three history rows (FIL-IDEA44), loaded together. A row that fails to load is left
 * empty and hides itself: history never breaks Buscar.
 */
export const getBuscarHistory = async (userId: string): Promise<BuscarHistory> => {
  const [fichas, people, watched] = await Promise.all([
    getRecentFichas(userId).catch(() => EMPTY_BUSCAR_HISTORY.fichas),
    getRecentPeople(userId).catch(() => EMPTY_BUSCAR_HISTORY.people),
    getRecentWatched(userId).catch(() => EMPTY_BUSCAR_HISTORY.watched),
  ]);
  return { fichas, people, watched };
};
