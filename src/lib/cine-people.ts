import { cineDirectorsOf, type CineDirector } from "@/lib/cine-directors";
import { isLatinName } from "@/lib/watchlist-credits";

/**
 * The faces on Cine (FIL-100): a director or an actor counts as «tu gente» once you have seen
 * enough of their films and liked them. One face per film at most, so the page stays quiet.
 */

/** Films seen before a person means something to you. */
export const HISTORY_MIN_SEEN = 3;
/** Mean of your own ratings, on the stored 1–10 scale: 8 is four stars. */
export const HISTORY_MIN_AVG = 8;
/** How deep in the cast a known actor still counts. */
export const CAST_DEPTH = 10;

export type PersonHistory = { seen: number; avgRating: number | null };

export type CineFace = CineDirector & {
  role: "director" | "cast";
  /** null when it is only the director's face, with no history of yours. */
  history: { seen: number; stars: string } | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The cast from `catalog.tmdbPeople`, in billing order, once each; like the directors, Latin names only. */
export const cineCastOf = (tmdbPeople: unknown, limit = CAST_DEPTH): CineDirector[] => {
  if (!Array.isArray(tmdbPeople)) {
    return [];
  }
  // Same validation as the directors: read the cast through it instead of repeating it.
  const cast = tmdbPeople
    .filter((item) => isRecord(item) && item.role === "cast")
    .map((item) => ({ ...(item as Record<string, unknown>), role: "director" }));
  return cineDirectorsOf(cast)
    .filter((person) => isLatinName(person.name))
    .slice(0, limit);
};

export const hasHistory = (history: PersonHistory | undefined): history is { seen: number; avgRating: number } =>
  history != null && history.seen >= HISTORY_MIN_SEEN && history.avgRating != null && history.avgRating >= HISTORY_MIN_AVG;

/** 8.4 on the stored scale → «4.2★»; whole stars carry no decimal. */
export const averageStars = (avgRating: number) => {
  const stars = Math.round(avgRating * 5) / 10;
  return `${Number.isInteger(stars) ? stars : stars.toFixed(1)}★`;
};

/** «14 vistas · 4.2★» */
export const historyLabel = (history: { seen: number; stars: string }) => `${history.seen} vistas · ${history.stars}`;

/** Who of this film you already follow: a director first, then the actor you rate best. */
export const knownFace = (
  directors: readonly CineDirector[],
  cast: readonly CineDirector[],
  histories: ReadonlyMap<number, PersonHistory>,
): CineFace | null => {
  const best = (people: readonly CineDirector[], role: CineFace["role"]): CineFace | null => {
    const known = people
      .flatMap((person) => {
        const history = histories.get(person.id);
        return hasHistory(history) ? [{ person, history }] : [];
      })
      .sort((a, b) => b.history.avgRating - a.history.avgRating || b.history.seen - a.history.seen)[0];
    return known
      ? { ...known.person, role, history: { seen: known.history.seen, stars: averageStars(known.history.avgRating) } }
      : null;
  };
  return best(directors, "director") ?? best(cast, "cast");
};

/** Próximos jueves always shows a face: yours, else the director's. */
export const faceOrDirector = (known: CineFace | null, directors: readonly CineDirector[]): CineFace | null =>
  known ?? (directors[0] ? { ...directors[0], role: "director", history: null } : null);

/** «De Christopher Nolan», «Con Sandra Hüller». */
export const faceLabel = (face: Pick<CineFace, "role" | "name">) => `${face.role === "director" ? "De" : "Con"} ${face.name}`;

/** «Con Ben Stiller y Robert De Niro», or nothing when the cast is unknown. */
export const castLine = (names: readonly string[], limit = 2) => {
  const shown = names.slice(0, limit);
  if (shown.length === 0) {
    return null;
  }
  return `Con ${shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(", ")} y ${shown.at(-1)}`}`;
};
