import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaPersona } from "@/components/para-ti/filas/Paginas";
import { cargarPersona } from "@/lib/filas/persona";
import { filaAbierta } from "@/lib/filas/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu gente" };

/** A director or an actor of the person's: what they have seen, and what is missing. */
export default async function PersonaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const [{ id }, { rol }] = await Promise.all([params, searchParams]);
  if (!/^\d{1,10}$/.test(id) || Number(id) === 0) notFound();
  const [persona, fila] = await Promise.all([cargarPersona(userId, Number(id), rol === "director" ? "director" : "cast"), filaAbierta(userId, `persona:${Number(id)}`)]);
  if (!persona) notFound();
  return <PaginaPersona persona={persona} fila={fila} />;
}
