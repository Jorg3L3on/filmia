import type { TitleKind } from "@/db/enums";
import type { PideKind, PideScope } from "@/lib/pide/request";

/**
 * FIL-128 · Para ti's three switches, pure: «Mis plataformas», «Películas» and «Series». They are
 * remembered per person (User.paraTiPrefs) and decide both what Claude is asked and what the deck
 * shows. One of «Películas» / «Series» is always on.
 */

export type ParaTiPrefs = { mine: boolean; movies: boolean; series: boolean };

export const DEFAULT_PREFS: ParaTiPrefs = { mine: true, movies: true, series: true };

/** Whatever is stored, read safely: a missing switch is on, and both kinds off means both on. */
export const parseParaTiPrefs = (value: unknown): ParaTiPrefs => {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const movies = record.movies !== false;
  const series = record.series !== false;
  return { mine: record.mine !== false, movies: movies || !series, series: series || !movies };
};

/** Flip one switch. Turning off the last kind turns the other one on instead of leaving none. */
export const togglePref = (prefs: ParaTiPrefs, which: keyof ParaTiPrefs): ParaTiPrefs => {
  if (which === "mine") return { ...prefs, mine: !prefs.mine };
  const next = { ...prefs, [which]: !prefs[which] };
  if (!next.movies && !next.series) return which === "movies" ? { ...next, series: true } : { ...next, movies: true };
  return next;
};

export const kindOfPrefs = (prefs: Pick<ParaTiPrefs, "movies" | "series">): PideKind => (prefs.movies && prefs.series ? "all" : prefs.movies ? "MOVIE" : "SERIES");

/** What Claude is told: only the person's platforms when the switch is on and they have any. */
export const scopeOfPrefs = (prefs: Pick<ParaTiPrefs, "mine">, hasPlatforms: boolean): PideScope => (prefs.mine && hasPlatforms ? "mine" : "all");

export const kindFitsPrefs = (kind: TitleKind, prefs: Pick<ParaTiPrefs, "movies" | "series">) => (kind === "SERIES" ? prefs.series : prefs.movies);

/** The one kind on screen, or null with both. */
export const onlyKindOf = (prefs: Pick<ParaTiPrefs, "movies" | "series">): "movies" | "series" | null => (prefs.movies && prefs.series ? null : prefs.movies ? "movies" : "series");

/** «Películas» and «Series» as drawn on the rows: neither pressed is both; a tap leaves only that one, and a second tap brings both back. */
export const toggleOnly = (prefs: ParaTiPrefs, which: "movies" | "series"): ParaTiPrefs =>
  onlyKindOf(prefs) === which ? { ...prefs, movies: true, series: true } : { ...prefs, movies: which === "movies", series: which === "series" };
