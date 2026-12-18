import type { RecentWatch } from "@/lib/history/types";
import type { SearchKind } from "@/lib/search-session";

/** «Lo último que viste» under Buscar's chips: Todos keeps everything, Películas and Series narrow it. */
export const watchedForKind = (watched: RecentWatch[], kind: SearchKind): RecentWatch[] =>
  kind === "ALL" ? watched : watched.filter((item) => item.kind === kind);

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

/** «1 dic», or «31 ene 2025» for another year. Diario keeps watches at UTC noon, so read UTC. */
export const watchedDayLabel = (iso: string, now: Date = new Date()): string => {
  const date = new Date(iso);
  const label = `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
  return date.getUTCFullYear() === now.getUTCFullYear() ? label : `${label} ${date.getUTCFullYear()}`;
};
