import type { Metadata } from "next";
import { SeMeAntoja } from "@/components/para-ti/Antojo";
import { readAiGate } from "@/lib/ai/store";
import { loadSets } from "@/lib/filas/store";
import { isPedidoId } from "@/lib/pide/pedidos";
import { listPedidos, loadPedido } from "@/lib/pide/pedidos-store";
import { refreshPideTitles } from "@/lib/pide/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
/** Claude thinks for a while on a request (FIL-I66): room beyond the default. */
export const maxDuration = 120;

export const metadata: Metadata = { title: "Se me antoja" };

/**
 * «Se me antoja» (FIL-I66, FIL-128): the person asks and Claude proposes, as a deck. `?h=` opens one
 * of their stored conversations and `?c=` is the card in the middle.
 */
export default async function AntojoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  const wanted = isPedidoId(params.h) ? params.h : null;
  const [gate, sets] = await Promise.all([readAiGate().catch(() => ({ state: "off" as const })), loadSets(userId)]);
  const [pedidos, stored] = await Promise.all([listPedidos(userId, sets).catch(() => []), wanted ? loadPedido(userId, wanted, sets).catch(() => null) : null]);
  const open = stored ? { id: stored.id, steps: stored.steps, titles: await refreshPideTitles(stored.titles, sets.saved) } : null;
  return <SeMeAntoja platforms={sets.platforms} aiOn={gate.state === "on"} prefs={sets.prefs} pedidos={pedidos} open={open} card={typeof params.c === "string" ? params.c : null} />;
}
