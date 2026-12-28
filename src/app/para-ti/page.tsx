import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Empezar } from "@/components/para-ti/filas/Empezar";
import { ParaTiFilas } from "@/components/para-ti/filas/ParaTiFilas";
import { filtroDe, loadSets, paginaDeFilas, paraEmpezar } from "@/lib/filas/store";
import { isPedidoId } from "@/lib/pide/pedidos";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
/** The first visit makes the rows here; after that they are only read. */
export const maxDuration = 60;

export const metadata: Metadata = { title: "Para ti" };

/**
 * Para ti: rows made for the person, without end. Asking Claude moved to «Se me antoja»
 * (`/para-ti/antojo`); links from before (`?h=`, `?c=`, `?antojo=`) go there.
 */
export default async function ParaTiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const params = await searchParams;
  if (isPedidoId(params.h)) {
    const card = typeof params.c === "string" ? `&c=${encodeURIComponent(params.c)}` : "";
    redirect(`/para-ti/antojo?h=${params.h}${card}`);
  }
  if (params.antojo !== undefined || params.c !== undefined) redirect("/para-ti/antojo");
  const [sets, empezar] = await Promise.all([loadSets(userId), paraEmpezar(userId)]);
  if (empezar) return <Empezar titles={empezar} />;
  const { filas, fin } = await paginaDeFilas(userId, filtroDe(sets.prefs, sets.platforms), []);
  return <ParaTiFilas quien={userId} platforms={sets.platforms} prefs={sets.prefs} filas={filas} fin={fin} />;
}
