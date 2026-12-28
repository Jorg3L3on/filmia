/**
 * TMDB image URLs and the «search is down» copy: pure, no fetch and no key, so client components
 * import them from here (FIL-54). `tmdb.ts` (the API, which reads TMDB_API_KEY) re-exports them.
 */

// Remote images (TMDB and the older full URLs stored in the catalog) are served
// as-is with `unoptimized`: the optimizer bills a Vercel transformation per image
// + width, and the origin already sends long-lived caching. Local assets (`/posters/*`,
// the logo) keep going through it. Same rule as PosterImage's `isExternal`.
export const isRemoteImage = (src: string | null | undefined) =>
  typeof src === "string" && /^https?:\/\//.test(src);

export const tmdbBackdropUrl = (
  backdropPath: string | null | undefined,
  size: "w780" | "w1280" = "w780",
) => {
  if (!backdropPath) {
    return null;
  }

  if (backdropPath.startsWith("http://") || backdropPath.startsWith("https://")) {
    return backdropPath;
  }

  return `https://image.tmdb.org/t/p/${size}${backdropPath}`;
};

export const tmdbPosterUrl = (
  posterPath: string | null | undefined,
  size: "w185" | "w342" | "w500" | "w780" = "w342",
) => {
  if (!posterPath) {
    return null;
  }

  if (posterPath.startsWith("http://") || posterPath.startsWith("https://")) {
    return posterPath;
  }

  if (posterPath.startsWith("/posters/")) {
    return posterPath;
  }

  return `https://image.tmdb.org/t/p/${size}${posterPath}`;
};

export const TMDB_UNAVAILABLE_COPY =
  "No se puede buscar títulos ahora. Tu diario y tus listas siguen disponibles.";

export const tmdbProviderLogoUrl = (
  logoPath: string | null | undefined,
  size: "w45" | "w92" = "w45",
) => {
  if (!logoPath) {
    return null;
  }

  return `https://image.tmdb.org/t/p/${size}${logoPath}`;
};

export const tmdbProfileUrl = (profilePath: string | null | undefined, size: "w185" | "h632" = "w185") =>
  profilePath ? `https://image.tmdb.org/t/p/${size}${profilePath}` : null;
