import { YEAR_TOP_SIZE } from "@/lib/cine-top";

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

/** «8 de 10 · quedan 2 lugares», «10 de 10 · tu top está completo». */
export const agregarPie = (count: number) => {
  const left = YEAR_TOP_SIZE - count;
  const lead = `${Math.min(count, YEAR_TOP_SIZE)} de ${YEAR_TOP_SIZE}`;
  return left <= 0 ? `${lead} · tu top está completo` : `${lead} · ${left === 1 ? "queda 1 lugar" : `quedan ${left} lugares`}`;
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
