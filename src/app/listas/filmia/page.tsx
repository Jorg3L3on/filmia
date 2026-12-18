import { PageHeader } from "@/components/PageHeader";
import { FilmiaListsAll } from "@/components/filmia-lists/all/FilmiaListsAll";
import { filterFilmiaLists, getFilmiaFollows, orderFollowedFirst, parseFilmiaListFilter } from "@/lib/filmia-lists/follow";
import { getPublishedFilmiaLists } from "@/lib/filmia-lists/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Listas de Filmia" } as const;

/**
 * FIL-I82-3 · «Ver todas»: every published Filmia list, the followed ones first, with the filter
 * «Lo dijo alguien / Selección de Filmia» (`?fuente=dijo|seleccion`).
 */
export default async function FilmiaListsPage({ searchParams }: { searchParams: Promise<{ fuente?: string | string[] }> }) {
  const userId = await requireUserId();
  const { fuente } = await searchParams;
  const filter = parseFilmiaListFilter(fuente);
  const all = await getPublishedFilmiaLists();
  const follows = await getFilmiaFollows(userId, all.map((list) => list.id));
  const lists = orderFollowedFirst(filterFilmiaLists(all, filter), follows);
  return (
    <div className="space-y-8" data-filmia-lists>
      <PageHeader title="Listas de Filmia" backHref="/listas" backLabel="Volver a Listas" />
      <FilmiaListsAll lists={lists} follows={follows} filter={filter} />
    </div>
  );
}
