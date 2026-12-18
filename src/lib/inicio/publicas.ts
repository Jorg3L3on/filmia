import { attributionLabel, FILMIA_LISTS_HREF, filmiaListHref, type FilmiaListSource } from "@/lib/filmia-lists/core";

/**
 * «Listas públicas» on Inicio (FIL-I85-7), pure: the published Filmia lists as covers, each with
 * how many of its titles the person has seen. No published list, no block.
 */

export const PUBLICAS_VISIBLE = 6;

export type PublicaInput = {
  id: string;
  slug: string;
  name: string;
  source: FilmiaListSource;
  saidBy?: string | null;
  itemCount: number;
  posters: { catalogId: string; posterPath: string | null }[];
};

export type Portada = {
  slug: string;
  name: string;
  href: string;
  /** «Selección de Filmia» or «Lo dijo …». */
  origen: string;
  posters: (string | null)[];
  seen: number;
  total: number;
  pct: number;
  /** «3 de 12 vistas». */
  line: string;
  label: string;
};

export type Publicas = { portadas: Portada[]; todasHref: string; todasLabel: string };

export const vistasLabel = (seen: number, total: number) => `${Math.min(seen, total)} de ${total} ${total === 1 ? "vista" : "vistas"}`;

export const publicasOf = (lists: readonly PublicaInput[], seenBy: ReadonlyMap<string, number>): Publicas | null => {
  // A list with no titles has nothing to show on a cover.
  const filled = lists.filter((list) => list.itemCount > 0);
  if (filled.length === 0) return null;
  const portadas = filled.slice(0, PUBLICAS_VISIBLE).map((list): Portada => {
    const seen = Math.min(seenBy.get(list.id) ?? 0, list.itemCount);
    const origen = attributionLabel(list);
    const line = vistasLabel(seen, list.itemCount);
    return {
      slug: list.slug,
      name: list.name,
      href: filmiaListHref(list.slug),
      origen,
      posters: list.posters.slice(0, 3).map((poster) => poster.posterPath),
      seen,
      total: list.itemCount,
      pct: Math.round((seen / list.itemCount) * 100),
      line,
      label: `${list.name}. ${origen}. ${line}`,
    };
  });
  return { portadas, todasHref: FILMIA_LISTS_HREF, todasLabel: filled.length === 1 ? "Ver la lista" : `Ver las ${filled.length}` };
};
