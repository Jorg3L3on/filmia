import { startTopLabel, watchedOfYearCopy, YEAR_TOP_ADD_NUDGE, YEAR_TOP_SIZE, yearTopCountLabel } from "@/lib/cine-top";

/**
 * «Lo mejor de {año}» on Inicio and on its list (FIL-I85-4), pure: what the card shows from the
 * person's own top of the year, and the words both screens share.
 */

export type MejorFilm = { titleId: string; name: string; posterPath: string | null };

/** One place of the strip under the number one. */
export type MejorLugar = { rank: number; film: MejorFilm };

/** The strip shows places 2 to this one; the rest hide behind «+N». */
export const MEJOR_LAST_PLACE = 9;

export type Mejor =
  | {
      kind: "top";
      year: number;
      title: string;
      /** «7 películas, en tu orden». */
      line: string;
      count: number;
      first: MejorFilm;
      /** Places 2 to 9 that have a film, in order. */
      lugares: MejorLugar[];
      /** Films past the ninth, shown as «+N» (0 when there are none). */
      mas: number;
      /** «¿Viste otra buena? Súmala» while the strip is not full; null once past nine. */
      invitacion: string | null;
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
  const films = top?.films ?? [];
  const first = films[0];
  if (!top || !first) {
    return {
      kind: "invita",
      year,
      title: mejorTitle(year),
      line: watchedCount === 0 ? `Marca como vistas las películas de ${year} y arma tu lista.` : watchedOfYearCopy(year, watchedCount),
      boton: startTopLabel(watchedCount),
      href: mejorEditHref(year),
    };
  }
  return {
    kind: "top",
    year,
    title: mejorTitle(year),
    line: `${yearTopCountLabel(films.length)}, en tu orden`,
    count: films.length,
    first,
    lugares: films.slice(1, MEJOR_LAST_PLACE).map((film, index) => ({ rank: index + 2, film })),
    mas: Math.max(0, films.length - MEJOR_LAST_PLACE),
    invitacion: films.length <= MEJOR_LAST_PLACE ? YEAR_TOP_ADD_NUDGE : null,
    listHref: `/listas/${top.listId}`,
    addHref: `/listas/${top.listId}?editar=agregar`,
    orderHref: `/listas/${top.listId}?editar=ordenar`,
  };
};

/** The podium reads 2, 1, 3: the first three places in the order they are drawn. */
export const podioOrder = <T,>(items: readonly T[]): { rank: number; item: T | null }[] =>
  [2, 1, 3].map((rank) => ({ rank, item: items[rank - 1] ?? null }));
