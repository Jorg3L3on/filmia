import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { attributionLabel, FILMIA_LISTS_HREF, FILMIA_SHELF_VISIBLE, filmiaListHref, initials } from "@/lib/filmia-lists/core";
import { getFilmiaFollows, newTitlesLabel, orderFollowedFirst, type FilmiaFollow } from "@/lib/filmia-lists/follow";
import { getFilmiaShelf } from "@/lib/filmia-lists/read";
import type { FilmiaListSummary } from "@/lib/filmia-lists/store";
import { requireUserId } from "@/lib/session";
import { focusRing, glassRowClass } from "@/lib/ui";
import { DeFilmiaShelfRetry } from "./DeFilmiaShelfRetry";

/**
 * FIL-I82-2 · «De Filmia» under Quiero ver in Listas: the published Filmia lists as a row of cards.
 * No published list, no section. A failed load shows Reintentar in this section only; the rest of
 * Listas renders as usual.
 */
export const DeFilmiaShelf = async () => {
  if (!FILMIA_SHELF_VISIBLE) return null;
  const userId = await requireUserId();
  let lists: FilmiaListSummary[];
  let follows: Map<string, FilmiaFollow>;
  try {
    lists = await getFilmiaShelf();
    follows = await getFilmiaFollows(userId, lists.map((list) => list.id));
  } catch (error) {
    console.error("[filmia-lists] shelf failed", error);
    return (
      <ShelfFrame>
        <DeFilmiaShelfRetry />
      </ShelfFrame>
    );
  }
  if (lists.length === 0) return null;
  return (
    <ShelfFrame showAll>
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 [scrollbar-width:none]">
        {orderFollowedFirst(lists, follows).map((list) => (
          <li key={list.id} className="w-[17rem] shrink-0 snap-start sm:w-[19rem]">
            <FilmiaListCard list={list} follow={follows.get(list.id)} />
          </li>
        ))}
      </ul>
    </ShelfFrame>
  );
};

const ShelfFrame = ({ children, showAll = false }: { children: React.ReactNode; showAll?: boolean }) => (
  <section data-section="de-filmia" aria-labelledby="de-filmia-title" className="space-y-4">
    <div className="flex items-center justify-between gap-3">
      <h2 id="de-filmia-title" className="flex items-center gap-2 text-lg font-semibold text-paper">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-white/15 text-xs font-bold text-white ring-1 ring-white/30">
          F
        </span>
        De Filmia
      </h2>
      {showAll ? (
        <Link href={FILMIA_LISTS_HREF} className={cn("-my-3 -mr-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-paper/85 hover:text-paper", focusRing)}>
          Ver todas
        </Link>
      ) : null}
    </div>
    {children}
  </section>
);

/** One Filmia list as a card; also used by «Ver todas». `follow`: the person follows it. */
export const FilmiaListCard = ({ list, follow }: { list: FilmiaListSummary; follow?: FilmiaFollow }) => {
  const said = list.source === "DIJO" && list.saidBy;
  return (
    <Link
      href={filmiaListHref(list.slug)}
      data-filmia-card={list.slug}
      className={cn(glassRowClass, "flex h-full min-h-40 flex-col gap-3 p-4 hover:bg-white/[0.06]", focusRing)}
    >
      {follow ? (
        <span className="flex flex-wrap items-center gap-2 text-sm" data-part="filmia-list-follow-state">
          {follow.newCount > 0 ? (
            <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#14181d]">
              <span aria-hidden="true">Nuevos títulos · {follow.newCount}</span>
              <span className="sr-only">Nuevos títulos: {newTitlesLabel(follow.newCount)}</span>
            </span>
          ) : null}
          <span className="rounded-full border border-white/25 px-2.5 py-0.5 text-paper">Siguiendo</span>
        </span>
      ) : null}
      <span className="flex -space-x-5" aria-hidden="true">
        {list.posters.map((poster, index) => (
          <span
            key={poster.catalogId}
            className="relative h-[84px] w-14 overflow-hidden rounded-lg border border-canvas bg-well shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
            style={{ zIndex: list.posters.length - index }}
          >
            <PosterImage name={poster.name} posterPath={poster.posterPath} sizes="56px" className="h-full rounded-none" ratio="fill" />
          </span>
        ))}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 font-serif text-lg leading-snug text-paper">{list.name}</span>
        <span className="mt-1.5 flex items-center gap-2 text-sm text-fog">
          {said ? (
            <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-white/10 text-[0.6rem] font-semibold text-paper">
              {initials(list.saidBy!)}
            </span>
          ) : null}
          <span className="truncate">{attributionLabel(list)}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 tabular-nums">{list.itemCount} títulos</span>
        </span>
      </span>
    </Link>
  );
};
