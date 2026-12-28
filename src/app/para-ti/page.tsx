import type { Metadata } from "next";
import { ParaTi } from "@/components/para-ti/ParaTi";
import { readAiGate } from "@/lib/ai/store";
import { loadHoy } from "@/lib/pide/hoy";
import { isPedidoId } from "@/lib/pide/pedidos";
import { listPedidos, loadPedido } from "@/lib/pide/pedidos-store";
import { loadPideSets, refreshPideTitles } from "@/lib/pide/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
/** Claude thinks for a while on a request (FIL-I66): room beyond the default. */
export const maxDuration = 120;

export const metadata: Metadata = { title: "Para ti" };

/**
 * Para ti (FIL-I66, redrawn in FIL-128): the person asks and Claude proposes, as a deck. It opens
 * on «Para ti hoy» (today's picks when the person already opened Para ti today, without what they
 * watched or dismissed since; the page asks Claude for them otherwise) or, with `?h=`, on one of
 * their stored conversations; `?c=` is the card in the middle. An old `?antojo=` link lands here too.
 */
export default async function ParaTiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const gate = await readAiGate().catch(() => ({ state: "off" as const }));
  const sets = await loadPideSets(userId);
  const wanted = isPedidoId(params.h) ? params.h : null;
  const [storedHoy, pedidos, stored] = await Promise.all([
    loadHoy(userId, sets.excluded).catch(() => null),
    listPedidos(userId, sets).catch(() => []),
    wanted ? loadPedido(userId, wanted, sets).catch(() => null) : null,
  ]);
  const [hoy, open] = await Promise.all([
    storedHoy ? refreshPideTitles(storedHoy, sets.saved).catch(() => storedHoy) : null,
    stored ? refreshPideTitles(stored.titles, sets.saved).then((titles) => ({ id: stored.id, steps: stored.steps, titles })) : null,
  ]);
  return (
    <ParaTi
      platforms={sets.platforms}
      aiOn={gate.state === "on"}
      hoy={hoy}
      prefs={sets.prefs}
      pedidos={pedidos}
      open={open}
      card={typeof params.c === "string" ? params.c : null}
    />
  );
}
