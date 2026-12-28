import type { Metadata } from "next";
import { TusPedidos } from "@/components/para-ti/TusPedidos";
import { loadSets } from "@/lib/filas/store";
import { listPedidos } from "@/lib/pide/pedidos-store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tus pedidos" };

export default async function PedidosPage() {
  const userId = await requireUserId();
  return <TusPedidos pedidos={await listPedidos(userId, await loadSets(userId))} />;
}
