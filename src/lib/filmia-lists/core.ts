/**
 * FIL-IDEA45 · Listas de Filmia: lists Filmia publishes for everyone. Pure helpers, safe for client
 * components (no database import). The database side is `store.ts`.
 */
import type { FILMIA_LIST_SOURCE_VALUES } from "@/db/enums";

export type FilmiaListSource = (typeof FILMIA_LIST_SOURCE_VALUES)[number];

/** «Ver todas»: every published Filmia list. */
export const FILMIA_LISTS_HREF = "/listas/filmia";
export const FILMIA_LISTS_ADMIN_HREF = "/admin/listas-filmia";

/** The «De Filmia» shelf in Listas is wired but hidden until its step ships (plan step 2). */
export const FILMIA_SHELF_VISIBLE = false;

export const filmiaListHref = (slug: string) => `${FILMIA_LISTS_HREF}/${encodeURIComponent(slug)}`;

export type FilmiaListMeta = {
  name: string;
  source: FilmiaListSource;
  saidBy?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
};

/** «Lo dijo Ana Pérez» or «Selección de Filmia». */
export const attributionLabel = (list: Pick<FilmiaListMeta, "source" | "saidBy">) =>
  list.source === "DIJO" && list.saidBy?.trim() ? `Lo dijo ${list.saidBy.trim()}` : "Selección de Filmia";

/** «Has visto 3 de 12». */
export const seenLabel = (seen: number, total: number) => `Has visto ${Math.min(seen, total)} de ${total}`;

/** Initials for a person: no photos of real people, only their initials. */
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * What a list needs before it can be saved: a name, and for «lo dijo» the person, the source and an
 * https link to it. Returns the problems in plain Spanish; empty means it is fine.
 */
export const validateFilmiaListMeta = (meta: FilmiaListMeta): string[] => {
  const problems: string[] = [];
  if (!meta.name.trim()) problems.push("Falta el nombre de la lista.");
  if (meta.source === "DIJO") {
    if (!meta.saidBy?.trim()) problems.push("Falta quién lo dijo.");
    if (!meta.sourceName?.trim()) problems.push("Falta la fuente.");
    if (!meta.sourceUrl?.trim() || !isHttpsUrl(meta.sourceUrl.trim())) problems.push("Falta el enlace a la fuente (https).");
  }
  return problems;
};
