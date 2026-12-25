import { getSharedReview } from "@/lib/share";
import { reviewCardVersion } from "@/lib/share-card-version";
import { reviewCard } from "../review-card";

export const dynamic = "force-dynamic";

/** A day, and private: a review stays on its owner's phone, never in the CDN. */
const CACHE = "private, max-age=86400";

/**
 * The card «Compartir» attaches: the link's own image under a URL that names its content (`v`). It
 * may be kept only when `v` is what the database says now, so an old card never sits under a new one.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const review = await getSharedReview((await params).token);
  if (!review) {
    return new Response("No encontrado", { status: 404 });
  }
  const current = new URL(request.url).searchParams.get("v") === reviewCardVersion(review);
  return reviewCard(review, current ? CACHE : undefined);
}
