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

/** The podium's three places in reading order, a missing one empty; the screen draws them 2, 1, 3 where it is wide (FIL-105). */
export const podioDe = <T,>(items: readonly T[]): { rank: number; item: T | null }[] =>
  [1, 2, 3].map((rank) => ({ rank, item: items[rank - 1] ?? null }));

const MX = "America/Mexico_City";
const monthNumber = new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: MX });
const monthShort = new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: MX });
const monthLong = new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: MX });

/** «Tu año» on the open top (FIL-105): how many, the mean of your ratings, and the month you saw the most. */
export type TuAno = {
  count: number;
  /** «8.2», «9»: one decimal at most; null when nothing is rated. */
  media: string | null;
  /** The month with the most films, when at least two share one; null otherwise. */
  mes: { corto: string; nombre: string; count: number } | null;
};

export const tuAno = (items: readonly { rating: number | null; watchedAt: Date | null }[]): TuAno => {
  const ratings = items.flatMap((item) => (item.rating != null ? [item.rating] : []));
  const media = ratings.length > 0 ? String(Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10) : null;
  // By month of the year, whatever the year: a film of 2026 seen in January still counts for January.
  const months = new Map<number, { count: number; last: Date }>();
  for (const item of items) {
    if (!item.watchedAt) continue;
    const month = Number(monthNumber.format(item.watchedAt));
    const entry = months.get(month);
    months.set(month, { count: (entry?.count ?? 0) + 1, last: entry && entry.last > item.watchedAt ? entry.last : item.watchedAt });
  }
  // Ties go to the month seen last.
  const best = [...months.values()].sort((a, b) => b.count - a.count || b.last.getTime() - a.last.getTime())[0];
  const corto = best ? monthShort.format(best.last).replace(".", "") : "";
  return {
    count: items.length,
    media,
    mes: best && best.count >= 2 ? { corto: corto.charAt(0).toUpperCase() + corto.slice(1), nombre: monthLong.format(best.last), count: best.count } : null,
  };
};

/** Under the title: «11 películas · tu nota media, 8.2». */
export const mejorResumen = (ano: TuAno) => `${yearTopCountLabel(ano.count)}${ano.media ? ` · tu nota media, ${ano.media}` : ""}`;

/** «tu mes: 5 de las 11». */
export const tuMesLinea = (ano: TuAno) => (ano.mes ? `tu mes: ${ano.mes.count} de ${ano.count === 1 ? "1" : `las ${ano.count}`}` : "");

/** Rows «Tú y IMDb» lists at most. */
export const TU_Y_IMDB_FILAS = 5;

export type Coincidencia<T> = { film: T; tu: number; imdb: number };

/**
 * «Tú y IMDb» (FIL-105): which of your first ten are also in the year's best by IMDb, with the
 * place in each list. Null when IMDb's list for that year is not there yet: the card hides.
 */
export const tuYImdb = <T extends { catalogId: string }>(year: number, top: readonly T[], imdb: readonly { catalogId: string; rank: number }[]) => {
  const first = top.slice(0, YEAR_TOP_SIZE);
  if (imdb.length === 0 || first.length === 0) return null;
  const rankOf = new Map(imdb.map((film) => [film.catalogId, film.rank]));
  const coinciden: Coincidencia<T>[] = first.flatMap((film, index) => {
    const rank = rankOf.get(film.catalogId);
    return rank != null ? [{ film, tu: index + 1, imdb: rank }] : [];
  });
  const de = first.length;
  const tus = de === 1 ? "Tu número 1" : `tus ${de} primeras`;
  const n = coinciden.length;
  return {
    coinciden,
    title: n === 0 ? "Tu top va por su lado" : de === 1 ? "Coinciden en tu número 1" : `Coinciden en ${n} de las ${de} primeras`,
    line:
      n === 0
        ? `${de === 1 ? "Tu número 1 no está" : `Ninguna de ${tus} está`} entre las ${imdb.length} mejores de ${year} según IMDb.`
        : de === 1
          ? `Tu número 1 también está en lo mejor de ${year} según IMDb.`
          : `${n === 1 ? "Una" : n} de ${tus} también ${n === 1 ? "está" : "están"} en lo mejor de ${year} según IMDb.`,
    href: `/cine/mejor/${year}`,
  };
};
