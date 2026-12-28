import Link from "next/link";
import { FilmiaListCard } from "@/components/filmia-lists/shelf/DeFilmiaShelf";
import { cn } from "@/lib/cn";
import { FILMIA_LISTS_HREF } from "@/lib/filmia-lists/core";
import { FILMIA_LIST_FILTERS, type FilmiaFollow, type FilmiaListFilter } from "@/lib/filmia-lists/follow";
import type { FilmiaListSummary } from "@/lib/filmia-lists/store";
import { focusRing } from "@/lib/ui";

const filterHref = (value: FilmiaListFilter) => (value === "todas" ? FILMIA_LISTS_HREF : `${FILMIA_LISTS_HREF}?fuente=${value}`);

/**
 * FIL-I82-3 · «Ver todas»: every published Filmia list, the followed ones first, with the filter
 * «Lo dijo alguien / Selección de Filmia». The filter is a link, so it works without JavaScript and
 * the address keeps it.
 */
export const FilmiaListsAll = ({
  lists,
  follows,
  filter,
}: {
  lists: FilmiaListSummary[];
  follows: ReadonlyMap<string, FilmiaFollow>;
  filter: FilmiaListFilter;
}) => (
  <section data-part="filmia-lists-all" className="space-y-5">
    <nav aria-label="Filtrar listas de Filmia" className="flex flex-wrap gap-2">
      {FILMIA_LIST_FILTERS.map((option) => {
        const active = option.value === filter;
        return (
          <Link
            key={option.value}
            href={filterHref(option.value)}
            aria-current={active ? "page" : undefined}
            scroll={false}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm transition-colors",
              active ? "border-white bg-white text-[#14181d]" : "border-white/15 text-fog hover:border-white/30 hover:text-paper",
              focusRing,
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
    {lists.length === 0 ? (
      <p className="rounded-2xl border border-white/10 px-4 py-6 text-center text-fog">
        {filter === "todas" ? "Aún no hay listas de Filmia." : "No hay listas de este tipo todavía."}
      </p>
    ) : (
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lists.map((list) => (
          <li key={list.id}>
            <FilmiaListCard list={list} follow={follows.get(list.id)} />
          </li>
        ))}
      </ul>
    )}
  </section>
);
