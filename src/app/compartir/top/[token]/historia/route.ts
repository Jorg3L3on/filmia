import { topCardVersion } from "@/lib/share-card-version";
import { getSharedTop } from "@/lib/share-top-store";
import { topStory } from "../top-card";

export const dynamic = "force-dynamic";

/** Only on the person's own phone: the image carries their name. */
const CACHE = "private, max-age=86400";

/**
 * The 9:16 image of a year top (FIL-154). As the other cards, it may be kept only when `v` is what
 * the database says now, and only with every poster in place.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const top = await getSharedTop((await params).token);
  if (!top) {
    return new Response("No encontrado", { status: 404 });
  }
  const current = new URL(request.url).searchParams.get("v") === topCardVersion(top);
  return topStory(top, current ? CACHE : undefined);
}
