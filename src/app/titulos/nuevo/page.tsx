import { redirect } from "next/navigation";
import { buildSearchHref } from "@/lib/search-session";

export const metadata = {
  title: "Buscar",
} as const;

/** The old «Nuevo título» address: Buscar took its place, with the search it brings. */
export default async function NewTitlePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  redirect(buildSearchHref(typeof q === "string" ? q : ""));
}
