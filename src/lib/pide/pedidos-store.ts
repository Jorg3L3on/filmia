import { and, desc, eq, notInArray } from "drizzle-orm";
import { db, paraTiPedido } from "@/db";
import { cubiertasDe, type Antojo } from "@/lib/pide/antojos";
import type { PideTitle } from "@/lib/pide/engine";
import { addToPedido, PEDIDOS_KEEP, readStoredSteps, readStoredTitles, summaryOf, type Pedido, type PedidoSummary } from "@/lib/pide/pedidos";

/**
 * FIL-128 · «Tus pedidos» over Postgres. Every read and write is scoped to the person: another
 * person's pedido reads as missing. Only the last 30 are kept; older ones go when a new one lands.
 */

const pedidoOf = (row: { id: string; steps: unknown; titles: unknown }): Pedido => ({ id: row.id, steps: readStoredSteps(row.steps), titles: readStoredTitles(row.titles) });

/** The person's conversations, newest first, with the covers that are still theirs to watch. */
export const listPedidos = async (userId: string, sets: { excluded: ReadonlySet<string>; saved: ReadonlySet<string> }): Promise<Antojo[]> => {
  const rows = await db.select().from(paraTiPedido).where(eq(paraTiPedido.userId, userId)).orderBy(desc(paraTiPedido.updatedAt)).limit(PEDIDOS_KEEP);
  return rows.map((row) => {
    const pedido = pedidoOf(row);
    const titles = pedido.titles.filter((title) => stays(title, sets.excluded));
    return { ...summaryOf({ ...pedido, titles }, row.updatedAt, sets.saved), covers: cubiertasDe(titles) };
  });
};

/** What the person watched or dismissed leaves a conversation, except the title they asked it to find. */
const stays = (title: PideTitle, excluded: ReadonlySet<string>) => title.match === true || !excluded.has(title.key);

/** One conversation with its cards, minus what the person watched or dismissed since; null when it is not theirs. */
export const loadPedido = async (userId: string, id: string, sets: { excluded: ReadonlySet<string>; saved: ReadonlySet<string> }): Promise<Pedido | null> => {
  const row = await db.query.paraTiPedido.findFirst({ where: and(eq(paraTiPedido.id, id), eq(paraTiPedido.userId, userId)) });
  if (!row) return null;
  const pedido = pedidoOf(row);
  return { ...pedido, titles: pedido.titles.filter((title) => stays(title, sets.excluded)).map((title) => ({ ...title, saved: sets.saved.has(title.key) })) };
};

/**
 * An answer joins a conversation (a new one when `id` is unknown). `text: null` adds titles
 * without a new step. Returns the row's summary, or null when `id` belongs to someone else.
 */
export const savePedidoAnswer = async (
  userId: string,
  id: string,
  text: string | null,
  arrived: readonly PideTitle[],
  now = new Date(),
): Promise<PedidoSummary | null> => {
  const row = await db.query.paraTiPedido.findFirst({ where: eq(paraTiPedido.id, id) });
  if (row && row.userId !== userId) return null;
  const pedido = addToPedido(row ? pedidoOf(row) : null, id, text, arrived);
  if (pedido.titles.length === 0) return null;
  await db
    .insert(paraTiPedido)
    .values({ id, userId, steps: pedido.steps, titles: pedido.titles, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: paraTiPedido.id, set: { steps: pedido.steps, titles: pedido.titles, updatedAt: now } });
  // Only the last 30 stay.
  const keep = await db.select({ id: paraTiPedido.id }).from(paraTiPedido).where(eq(paraTiPedido.userId, userId)).orderBy(desc(paraTiPedido.updatedAt)).limit(PEDIDOS_KEEP);
  if (keep.length >= PEDIDOS_KEEP) {
    await db.delete(paraTiPedido).where(and(eq(paraTiPedido.userId, userId), notInArray(paraTiPedido.id, keep.map((item) => item.id))));
  }
  return summaryOf(pedido, now);
};

export const deletePedido = async (userId: string, id: string) => {
  const gone = await db.delete(paraTiPedido).where(and(eq(paraTiPedido.id, id), eq(paraTiPedido.userId, userId))).returning({ id: paraTiPedido.id });
  return gone.length > 0;
};

export const deleteAllPedidos = async (userId: string) => {
  await db.delete(paraTiPedido).where(eq(paraTiPedido.userId, userId));
};
