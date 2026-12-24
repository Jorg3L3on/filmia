import { getSharedTitle } from "@/lib/share";
import { titleCardVersion } from "@/lib/share-card-version";
import { titleCard } from "../title-card";

export const dynamic = "force-dynamic";

/** A day, and public: only catalog data, the same for everyone. */
const CACHE = "public, max-age=86400, s-maxage=86400";

/**
 * The card «Compartir» attaches: the link's own image under a URL that names its content (`v`). It
 * may be kept only when `v` is what the database says now, so an old card never sits under a new one.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const title = await getSharedTitle((await params).token);
  if (!title) {
    return new Response("No encontrado", { status: 404 });
  }
  const current = new URL(request.url).searchParams.get("v") === titleCardVersion(title);
  return titleCard(title, current ? CACHE : undefined);
}
