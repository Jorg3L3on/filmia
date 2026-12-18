import { startTopLabel, watchedOfYearCopy, YEAR_TOP_SIZE } from "@/lib/cine-top";

/**
 * «Lo mejor de {año}» on Inicio and on its list (FIL-I85-4), pure: what the card shows from the
 * person's own top of the year, and the words both screens share.
 */

export type MejorFilm = { titleId: string; name: string; posterPath: string | null };

/** One place of the strip under the number one: a film, or a place still free. */
export type MejorLugar = { rank: number; film: MejorFilm | null };

export type Mejor =
  | {
      kind: "top";
      year: number;
      title: string;
      /** «7 de 10, en tu orden». */
      line: string;
      count: number;
      first: MejorFilm;
      /** Places 2 to 10, in order. */
      lugares: MejorLugar[];
      listHref: string;
      /** The list, opened on its «Agregar película» sheet, and on «Ordenar». */
      addHref: string;
      orderHref: string;
    }
  | { kind: "invita"; year: number; title: string; line: string; boton: string; href: string };

export const mejorTitle = (year: number) => `Lo mejor de ${year}`;

/** Where a top that does not exist yet is started. */
export const mejorEditHref = (year: number) => `/cine/mejor/${year}`;

export const mejorCount = (count: number) => `${Math.min(count, YEAR_TOP_SIZE)} de ${YEAR_TOP_SIZE}`;

/** The first free place and how many are left: null once the ten are taken. */
export const mejorLibre = (count: number) => {
  const left = YEAR_TOP_SIZE - count;
  if (left <= 0) return null;
  return {
    rank: count + 1,
    title: `Tu número ${count + 1} sigue libre`,
    line: left === 1 ? "Te falta 1 para cerrar tu top 10" : `Te faltan ${left} para cerrar tu top 10`,
  };
};

export const mejorOf = ({
  year,
  top,
  watchedCount,
}: {
  year: number;
  top: { listId: string; films: MejorFilm[] } | null;
  /** Films of that year the person has seen: what a top can hold. */
  watchedCount: number;
}): Mejor => {
  const films = (top?.films ?? []).slice(0, YEAR_TOP_SIZE);
  const first = films[0];
  if (!top || !first) {
    return {
      kind: "invita",
      year,
      title: mejorTitle(year),
      line: watchedCount === 0 ? `Marca como vistas las películas de ${year} y arma tu top 10.` : watchedOfYearCopy(year, watchedCount),
      boton: startTopLabel(watchedCount),
      href: mejorEditHref(year),
    };
  }
  return {
    kind: "top",
    year,
    title: mejorTitle(year),
    line: `${mejorCount(films.length)}, en tu orden`,
    count: films.length,
    first,
    lugares: Array.from({ length: YEAR_TOP_SIZE - 1 }, (_, index) => ({ rank: index + 2, film: films[index + 1] ?? null })),
    listHref: `/listas/${top.listId}`,
    addHref: `/listas/${top.listId}?editar=agregar`,
    orderHref: `/listas/${top.listId}?editar=ordenar`,
  };
};

/** The podium reads 2, 1, 3: the first three places in the order they are drawn. */
export const podioOrder = <T,>(items: readonly T[]): { rank: number; item: T | null }[] =>
  [2, 1, 3].map((rank) => ({ rank, item: items[rank - 1] ?? null }));
