import { NextResponse } from "next/server";
import { salas } from "@/lib/juegos/sala/salas";
import { getCurrentSession } from "@/lib/session";

/**
 * What every screen of a game room asks for, about once a second (FIL-107): the room as that
 * screen may see it. A phone says who it is with the token of its seat, in `x-butaca`; the shared
 * screen asks with `?como=pantalla` and the organizer's session. Reading is all this does, except
 * that whoever asks after a deadline moves the game on.
 */
export const dynamic = "force-dynamic";

export const GET = async (request: Request, { params }: { params: Promise<{ clave: string }> }) => {
  const { clave } = await params;
  const pantalla = new URL(request.url).searchParams.get("como") === "pantalla";
  // The cookie's signature is enough here: this only reads what is already on the shared screen.
  const userId = pantalla ? ((await getCurrentSession())?.user?.id ?? null) : null;
  const respuesta = await salas.foto(clave, { pantalla, userId, token: request.headers.get("x-butaca") });
  return NextResponse.json(respuesta, { status: respuesta.ok ? 200 : 404, headers: { "cache-control": "no-store" } });
};
