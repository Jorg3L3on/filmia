import { recordOpenedNote } from "@/lib/history/record-opened";
import { getLiveSessionUser } from "@/lib/session";

export const runtime = "nodejs";

/**
 * POST /api/historial: notes the ficha or person just opened (FIL-I81), sent by `noteOpened`.
 * JSON only, so another site cannot post it without asking first. History never breaks a page:
 * a note that cannot be kept is answered the same way.
 */
export const POST = async (request: Request) => {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }
  const userId = (await getLiveSessionUser())?.id;
  if (!userId) {
    return new Response(null, { status: 401 });
  }
  try {
    await recordOpenedNote(userId, await request.json());
  } catch (error) {
    console.error("[history] could not note what was opened", error);
  }
  return new Response(null, { status: 204 });
};
