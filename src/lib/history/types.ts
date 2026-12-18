import type { TitleKind } from "@/db/enums";
import type { PersonRole } from "@/lib/person-filmography";

/**
 * FIL-IDEA44 · «Tu historial al entrar a Buscar». Client-safe shapes of the three history rows
 * that sit on top of Buscar's start screen. The loaders live next to this file (server only).
 */

/** Each row shows at most this many, newest first. */
export const HISTORY_ROW_SIZE = 15;

/** «Abriste hace poco»: a ficha the person opened, in their library or not. */
export type RecentFicha = {
  kind: TitleKind;
  tmdbId: number;
  name: string;
  posterPath: string | null;
  year: number | null;
  /** ISO timestamp of the last time it was opened. */
  openedAt: string;
};

/**
 * The role a person was opened as: one of the person view's roles, or «guion» for a writer
 * opened from a ficha's credits.
 */
export type HistoryPersonRole = PersonRole | "guion";

/** «Personas que viste»: a person page that was opened, with the role it was opened as. */
export type RecentPerson = {
  tmdbPersonId: number;
  name: string;
  profilePath: string | null;
  role: HistoryPersonRole;
  /** «Dirección», «Actriz», «Guion»…; null falls back to the role's label. */
  roleLabel: string | null;
  openedAt: string;
};

/** «Lo último que viste»: a Diario entry, newest watch first. */
export type RecentWatch = {
  titleId: string;
  kind: TitleKind;
  name: string;
  posterPath: string | null;
  /** ISO date of the watch (Diario keeps it at UTC noon). */
  watchedAt: string;
  rating: number | null;
};

export type BuscarHistory = {
  fichas: RecentFicha[];
  people: RecentPerson[];
  watched: RecentWatch[];
};

export const EMPTY_BUSCAR_HISTORY: BuscarHistory = { fichas: [], people: [], watched: [] };

/** True when at least one of the three rows has something to show. */
export const hasBuscarHistory = (history: BuscarHistory): boolean =>
  history.fichas.length > 0 || history.people.length > 0 || history.watched.length > 0;
