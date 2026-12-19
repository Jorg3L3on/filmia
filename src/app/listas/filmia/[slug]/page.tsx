import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmiaListHeader } from "@/components/filmia-lists/detail/FilmiaListHeader";
import { FilmiaFichas } from "@/components/filmia-lists/detail/FilmiaFichas";
import { FollowButton } from "@/components/filmia-lists/follow/FollowButton";
import { isAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { FILMIA_LISTS_ADMIN_HREF } from "@/lib/filmia-lists/core";
import { isFollowingFilmiaList, markFilmiaListSeen } from "@/lib/filmia-lists/follow";
import { getFilmiaListForUser } from "@/lib/filmia-lists/read";
import { getLiveSessionUser, requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

/**
 * FIL-I82-2 · one Filmia list: who said it with source and link (or «Selección de Filmia»),
 * «Has visto N de M», where to watch each title in Mexico and «Todas a Quiero ver». «Seguir» since
 * FIL-I82-3. The titles in the «Fichas» view since FIL-I87-2.
 */
export default async function FilmiaListPage({ params }: { params: Promise<{ slug: string }> }) {
  const userId = await requireUserId();
  const { slug } = await params;
  const list = await getFilmiaListForUser(decodeURIComponent(slug), userId);
  if (!list) notFound();
  // FIL-I82-3 · opening a followed list clears its «Nuevos títulos» in the shelf.
  const [following, user] = await Promise.all([isFollowingFilmiaList(userId, list.id), getLiveSessionUser()]);
  // FIL-I87-3 · only the admin gets «Añadir películas» at the end of the strip, to this list's editor.
  const editHref = isAdmin(user) ? `${FILMIA_LISTS_ADMIN_HREF}?lista=${encodeURIComponent(list.slug)}` : null;
  if (following) await markFilmiaListSeen(userId, list.id);
  return (
    <div className="space-y-5 sm:space-y-6" data-filmia-list={list.slug}>
      <FilmiaListHeader
        list={list}
        nav={
          <>
            <Link
              href="/listas"
              aria-label="Volver a Listas"
              className={cn(
                "press-scale grid size-10 place-items-center rounded-full border border-white/15 bg-black/30 text-paper backdrop-blur-md transition-colors hover:bg-black/45",
                focusRing,
              )}
            >
              <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </Link>
            <FollowButton slug={list.slug} following={following} />
          </>
        }
      />
      <FilmiaFichas slug={list.slug} items={list.items} hasPlatforms={list.hasPlatforms} editHref={editHref} />
    </div>
  );
}
