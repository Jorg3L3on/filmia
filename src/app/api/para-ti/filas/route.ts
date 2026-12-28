import { NextResponse } from "next/server";
import { anotarFilas } from "@/app/actions/filas";
import { filasDeNuevo, filtroDe, loadSets, paginaDeFilas } from "@/lib/filas/store";
import { parseParaTiPrefs } from "@/lib/pide/prefs";
import { getLiveSessionUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** A filter used for the first time makes its rows here. */
export const maxDuration = 60;

const keysOf = (value: unknown) => (Array.isArray(value) ? value : []).filter((key): key is string => typeof key === "string" && key.length <= 120).slice(0, 200);

/**
 * What Para ti asks for while it scrolls. A route and not a server action: actions run one behind
 * the other, and scrolling must not wait for a save.
 * - `prefs` + `shown`: the next rows, after the keys already on the page.
 * - `otra`: these same rows as they are now (the page came back from a ficha).
 * - `vistas`: the rows that were on screen, sent as the page goes away.
 */
export const POST = async (request: Request) => {
  const user = await getLiveSessionUser();
  if (!user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { prefs?: unknown; shown?: unknown; otra?: unknown; vistas?: unknown };
  const headers = { "cache-control": "no-store" };
  if (Array.isArray(body.vistas)) {
    await anotarFilas(body.vistas);
    return new Response(null, { status: 204, headers });
  }
  if (Array.isArray(body.otra)) return NextResponse.json({ filas: await filasDeNuevo(user.id, keysOf(body.otra)) }, { headers });
  const sets = await loadSets(user.id);
  return NextResponse.json(await paginaDeFilas(user.id, filtroDe(parseParaTiPrefs(body.prefs), sets.platforms), keysOf(body.shown)), { headers });
};
