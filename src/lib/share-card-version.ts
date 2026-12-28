import { createHash } from "node:crypto";
import type { SharedReview, SharedTitle } from "@/lib/share";
import type { SharedTop } from "@/lib/share-top-store";

/**
 * What a share card draws, as a short hash: it travels in the URL «Compartir» fetches, so the phone
 * may keep the image and an edit is another URL. A field drawn on the card must be in its list.
 */
const version = (fields: (string | number | null)[]) =>
  createHash("sha256").update(JSON.stringify(fields)).digest("base64url").slice(0, 16);

export const reviewCardVersion = ({
  name,
  year,
  kind,
  posterPath,
  rating,
  review,
}: Pick<SharedReview, "name" | "year" | "kind" | "posterPath" | "rating" | "review">) =>
  version([name, year, kind, posterPath, rating, review?.trim() || null]);

export const titleCardVersion = ({
  name,
  year,
  kind,
  posterPath,
  overview,
}: Pick<SharedTitle, "name" | "year" | "kind" | "posterPath" | "overview">) =>
  version([name, year, kind, posterPath, overview?.trim() || null]);

/** Raise it when the drawing changes: a phone may hold yesterday's image for a day. */
const TOP_DRAWING = 1;

export const topCardVersion = ({ year, owner, films }: SharedTop) =>
  version([TOP_DRAWING, year, owner, ...films.flatMap((film) => [film.name, film.posterPath])]);
