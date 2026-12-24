"use server";

import { TitleKind } from "@/db/enums";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import { requireUserId } from "@/lib/session";
import { removeFromWatchlistFor } from "@/lib/title-writes";
import { dropIfEmpty, ownPart } from "@/components/ficha/saga/SagaTeToca";

export type SigueFilm = { tmdbId: number; name: string; originalName: string | null; year: number | null; posterPath: string | null };

const NAME_MAX = 300;

/**
 * «Quiero ver» / «Avísame» on «Lo que sigue» (FIL-I95-5): adds the film to your
 * Quiero ver (which arms the premiere alert when it is not out) or takes it out.
 * Callable with any arguments, so the snapshot is checked first.
 */
export const toggleSigueWatchlist = async (
  film: SigueFilm,
  on: boolean,
): Promise<{ ok: boolean; inWatchlist: boolean }> => {
  const userId = await requireUserId();
  const tmdbId = Number(film?.tmdbId);
  const name = typeof film?.name === "string" ? film.name.trim().slice(0, NAME_MAX) : "";
  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !name) {
    return { ok: false, inWatchlist: !on };
  }
  try {
    if (on) {
      const added = await upsertTitleFromTmdbForUser(userId, {
        tmdbId,
        kind: TitleKind.MOVIE,
        name,
        originalName: typeof film.originalName === "string" ? film.originalName.slice(0, NAME_MAX) : null,
        year: Number.isInteger(film.year) ? film.year : null,
        posterPath: typeof film.posterPath === "string" ? film.posterPath.slice(0, NAME_MAX) : null,
        destination: "watchlist",
      });
      return { ok: added.ok, inWatchlist: added.ok };
    }
    const own = await ownPart(userId, tmdbId);
    if (own.titleId) {
      await removeFromWatchlistFor(userId, own.titleId);
      await dropIfEmpty(userId, own.titleId).catch(() => undefined);
    }
    return { ok: true, inWatchlist: false };
  } catch {
    return { ok: false, inWatchlist: !on };
  }
};
