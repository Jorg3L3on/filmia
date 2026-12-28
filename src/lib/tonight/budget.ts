/** Runtime and genre filters of `filterRecommendations` (MCP). Pure. */

/** A card fits when its runtime is known and within the limit; no limit fits everything. */
export const fitsRuntime = (runtimeMinutes: number | null | undefined, maxRuntimeMin: number | null | undefined) =>
  maxRuntimeMin == null || (runtimeMinutes != null && runtimeMinutes <= maxRuntimeMin);

/** Accents and case do not count («Animacion» = «Animación»), like the single `genre` filter. */
export const foldGenre = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Any-match: the card has at least one of `genres` (whole names, folded). No list matches all. */
export const matchesGenres = (
  cardGenres: readonly { name: string }[] | null | undefined,
  genres: readonly string[] | null | undefined,
) => {
  if (!genres?.length) return true;
  const wanted = new Set(genres.map(foldGenre));
  return (cardGenres ?? []).some((genre) => wanted.has(foldGenre(genre.name)));
};
