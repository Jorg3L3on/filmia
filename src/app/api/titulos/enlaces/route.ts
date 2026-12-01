import { NextResponse } from "next/server";
import type { TitleKind } from "@/db/enums";
import { getLiveSessionUser } from "@/lib/session";
import { titleWatchIds } from "@/lib/watch-ids";

export const runtime = "nodejs";

/**
 * FIL-I66 · each service's own id for one title (Wikidata, cached a week), so «Abrir en …» in
 * Para ti opens the title itself. Signed-in only; `?kind=MOVIE|SERIES&tmdbId=603`.
 */
export const GET = async (request: Request) => {
  if (!(await getLiveSessionUser())?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const tmdbId = Number(url.searchParams.get("tmdbId"));
  if ((kind !== "MOVIE" && kind !== "SERIES") || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const ids = await titleWatchIds(kind as TitleKind, tmdbId);
  return NextResponse.json({ ids }, { headers: { "cache-control": "private, max-age=3600" } });
};
