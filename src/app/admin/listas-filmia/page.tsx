import Link from "next/link";
import { FilmiaListsEditor, type FilmiaEditorList } from "@/components/filmia-lists/admin/FilmiaListsEditor";
import { requireAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { readAiGate } from "@/lib/ai/store";
import { filmiaWhere } from "@/lib/filmia-lists/read";
import { getAllFilmiaLists, getFilmiaListBySlug } from "@/lib/filmia-lists/store";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";
/** «Pedir borrador» waits for Claude and the catalog lookups (FIL-I82-5). */
export const maxDuration = 120;

export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin · Listas de Filmia", robots: { index: false, follow: false } };
};

/**
 * /admin/listas-filmia (FIL-I82-4): the editor for Filmia's lists. Create a list («lo dijo» with
 * person, source and link, or «selección de Filmia»), add and order titles by hand, save it as a
 * draft and publish or unpublish it. Only the admin gets here; everyone else a 404.
 */
export default async function AdminFilmiaListsPage({ searchParams }: { searchParams: Promise<{ lista?: string | string[] }> }) {
  await requireAdmin();
  const [rows, gate, query] = await Promise.all([getAllFilmiaLists(), readAiGate(), searchParams]);
  // FIL-I87-3 · «Añadir películas» in a list's Fichas view opens the editor on that list.
  const wanted = typeof query.lista === "string" ? query.lista : null;
  const lists: FilmiaEditorList[] = (
    await Promise.all(rows.map((row) => getFilmiaListBySlug(row.slug, { includeDrafts: true })))
  )
    .filter((list) => list !== null)
    .map((list) => ({
      id: list.id,
      slug: list.slug,
      name: list.name,
      description: list.description,
      source: list.source,
      saidBy: list.saidBy,
      sourceName: list.sourceName,
      sourceUrl: list.sourceUrl,
      year: list.year,
      published: list.publishedAt !== null,
      items: list.items.map((item) => ({
        catalogId: item.catalogId,
        name: item.name,
        year: item.year ?? null,
        kind: item.kind,
        posterPath: item.posterPath ?? null,
        pending: item.pending,
        where: filmiaWhere(parseStoredWatchProviders(item.watchProvidersMx), [])?.label ?? null,
      })),
    }));
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-10" data-admin-filmia-lists>
      <header className="flex flex-col gap-1.5">
        <p className="text-xs uppercase tracking-[0.08em] text-fog">
          <Link href="/admin" className={cn("hover:text-paper", focusRing)}>
            Admin
          </Link>{" "}
          · solo tú
        </p>
        <h1 className="font-serif text-[2.1rem] font-semibold leading-tight text-paper">Listas de Filmia</h1>
        <p className="text-sm text-fog">
          Arma una lista a mano, guárdala como borrador y publícala cuando esté lista: entonces aparece en Listas para
          todos.
        </p>
      </header>
      <FilmiaListsEditor lists={lists} aiOn={gate.state === "on"} initialId={lists.find((list) => list.slug === wanted)?.id ?? null} />
    </div>
  );
}
