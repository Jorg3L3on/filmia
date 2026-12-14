/**
 * La saga completa en la ficha (FIL-I77). A film's saga is TMDB's official
 * collection as it comes (`belongs_to_collection` + `GET /collection/{id}`):
 * volunteers edit it, so a short or split saga is shown as it is, never filled
 * in. Parts are ordered by release date; parts without a date go last, in
 * TMDB's order. Movies only: series already order their seasons.
 *
 * Pure: no TMDB, no database. `@/lib/saga/store` fetches and caches.
 */

export type TmdbCollectionRef = { id?: number | null; name?: string | null } | null | undefined;

export type TmdbCollectionPart = {
  id?: number | null;
  title?: string | null;
  original_title?: string | null;
  release_date?: string | null;
  poster_path?: string | null;
  media_type?: string | null;
};

export type TmdbCollectionPayload = {
  id?: number | null;
  name?: string | null;
  parts?: TmdbCollectionPart[] | null;
};

export type SagaPart = {
  tmdbId: number;
  name: string;
  originalName: string | null;
  /** YYYY-MM-DD, or null when TMDB has no date yet. */
  releaseDate: string | null;
  year: number | null;
  posterPath: string | null;
  /** 1-based place in release order. */
  part: number;
  current: boolean;
};

export type Saga = {
  collectionId: number;
  /** «Alien», not «Alien - Colección»: TMDB's suffix is dropped. */
  name: string;
  parts: SagaPart[];
  /** 1-based part of the film whose ficha is open. */
  currentPart: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const releaseDateOf = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";
  return ISO_DATE.test(trimmed) ? trimmed : null;
};

/** TMDB names a collection «Alien - Colección» (es-MX) or «Alien Collection» (en). */
export const sagaDisplayName = (raw: string | null | undefined) => {
  const name = raw?.trim() ?? "";
  const cleaned = name
    .replace(/\s*[-–—:]\s*(colecci[oó]n|saga|trilog[ií]a)\s*$/i, "")
    .replace(/^(colecci[oó]n|saga|trilog[ií]a)\s*(de\s+)?/i, "")
    .replace(/\s+(collection|colecci[oó]n)\s*$/i, "")
    .trim();
  return cleaned || name;
};

/**
 * The saga of `currentTmdbId`, or null when there is none to show: no
 * collection, fewer than two films, or the open film is not one of its parts.
 */
export const parseSaga = (
  payload: TmdbCollectionPayload | null | undefined,
  currentTmdbId: number,
): Saga | null => {
  const collectionId = payload?.id;
  if (!payload || typeof collectionId !== "number" || !Number.isInteger(collectionId) || collectionId <= 0) {
    return null;
  }

  const seen = new Set<number>();
  const rows = (payload.parts ?? []).flatMap((raw, index) => {
    const tmdbId = raw?.id;
    const name = raw?.title?.trim() || raw?.original_title?.trim() || "";
    if (typeof tmdbId !== "number" || !Number.isInteger(tmdbId) || tmdbId <= 0 || !name || seen.has(tmdbId)) {
      return [];
    }
    if (raw.media_type && raw.media_type !== "movie") {
      return [];
    }
    seen.add(tmdbId);
    const releaseDate = releaseDateOf(raw.release_date);
    const originalName = raw.original_title?.trim() || null;
    return [
      {
        index,
        tmdbId,
        name,
        originalName: originalName && originalName !== name ? originalName : null,
        releaseDate,
        year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
        posterPath: raw.poster_path?.trim() || null,
      },
    ];
  });

  if (rows.length < 2 || !rows.some((row) => row.tmdbId === currentTmdbId)) {
    return null;
  }

  rows.sort((a, b) => {
    if (a.releaseDate && b.releaseDate) {
      return a.releaseDate.localeCompare(b.releaseDate) || a.index - b.index;
    }
    if (a.releaseDate) return -1;
    if (b.releaseDate) return 1;
    return a.index - b.index;
  });

  const parts: SagaPart[] = rows.map((row, position) => ({
    tmdbId: row.tmdbId,
    name: row.name,
    originalName: row.originalName,
    releaseDate: row.releaseDate,
    year: row.year,
    posterPath: row.posterPath,
    part: position + 1,
    current: row.tmdbId === currentTmdbId,
  }));

  return {
    collectionId,
    name: sagaDisplayName(payload.name),
    parts,
    currentPart: parts.find((part) => part.current)!.part,
  };
};

/** The collection id in a movie's details, or null. */
export const collectionIdOf = (ref: TmdbCollectionRef) => {
  const id = ref?.id;
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null;
};

/** Anchor of the ficha's «La saga» section: the hero pill scrolls here. */
export const SAGA_SECTION_ID = "la-saga";
