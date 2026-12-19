import { YEAR_TOP_SIZE, yearTopCountLabel } from "@/lib/cine-top";

/**
 * Adding to and ordering «Lo mejor de {año}» from its own list (FIL-I85-5), pure. The rules of a
 * top stay where they were (`yearTopError`): only films of that year the person saw, no length limit (FIL-I89).
 */

export type EditarParam = "agregar" | "ordenar";

export const parseEditar = (value: string | string[] | undefined): EditarParam | null => {
  const raw = Array.isArray(value) ? value.at(-1) : value;
  return raw === "agregar" || raw === "ordenar" ? raw : null;
};

/** The places still free, by number: «8», «9», «10». */
export const lugaresLibres = (count: number) =>
  Array.from({ length: Math.max(0, YEAR_TOP_SIZE - count) }, (_, index) => count + index + 1);

/** The line under the sheet's list (FIL-I89, no limit): «14 películas · tu siguiente es el 15». */
export const agregarPie = (count: number) => `${yearTopCountLabel(count)} · tu siguiente es el ${count + 1}`;

/** The row that closes the list: «Agrega tu número 15». */
export const agregaTuNumero = (count: number) => `Agrega tu número ${count + 1}`;

/** The line that marks where the first ten end, once the list goes past them. */
export const HASTA_AQUI = `Hasta aquí tu top ${YEAR_TOP_SIZE}`;

/** Moves one film to the place the person tapped (1-based); the same array when nothing changes. */
export const moverALugar = <T,>(order: readonly T[], from: number, rank: number): T[] => {
  const to = rank - 1;
  if (from < 0 || from >= order.length || to < 0 || to >= order.length || to === from) return order as T[];
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
};

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** What can still go in: films of the year the person saw that are not in the top, narrowed by the search. */
export const candidatasDe = <T extends { titleId: string; name: string }>(watched: readonly T[], picked: readonly string[], query: string): T[] => {
  const taken = new Set(picked);
  const needle = plain(query);
  return watched.filter((film) => !taken.has(film.titleId) && (needle === "" || plain(film.name).includes(needle)));
};

/** One place up or down; the same array when it cannot move. */
export const moverLugar = <T,>(order: readonly T[], index: number, direction: "up" | "down"): T[] => {
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) return order as T[];
  const next = [...order];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
};

/** What a screen reader hears after a move: «Duna ahora es tu número 2». */
export const avisoDeLugar = (name: string, rank: number) => `${name} ahora es tu número ${rank}`;

export const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

/** TMDB's discover stops at page 500. */
export const MAS_DEL_ANO_PAGINAS = 500;

/** The section under the person's own films (FIL-I90-1): «Más de 2026». */
export const masDelAnoTitulo = (year: number) => `Más de ${year}`;

/** The page to ask for after `page` came back with `count` films; null when there is no more. */
export const siguientePagina = (page: number, count: number) => (count <= 0 || page >= MAS_DEL_ANO_PAGINAS ? null : page + 1);

/** Adds a page to what is already listed; popularity moves between calls, so a film is never listed twice. */
export const sumarPagina = <T extends { tmdbId: number }>(current: readonly T[], incoming: readonly T[]): T[] => {
  const seen = new Set(current.map((film) => film.tmdbId));
  return [...current, ...incoming.filter((film) => !seen.has(film.tmdbId))];
};

/** The notice after «La vi»: «Duna» entró en tu número 4. */
export const avisoVista = (name: string, rank: number) => `«${name}» entró en tu número ${rank}`;

/** The order without one film, for «Deshacer». */
export const sinPelicula = (order: readonly string[], id: string) => order.filter((other) => other !== id);

/** Whether a name answers the search box (no accents, any case); an empty search answers everything. */
export const coincide = (name: string, query: string) => {
  const needle = plain(query);
  return needle === "" || plain(name).includes(needle);
};
