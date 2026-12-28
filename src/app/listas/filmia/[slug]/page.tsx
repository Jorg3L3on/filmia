import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { FilmiaListHeader } from "@/components/filmia-lists/detail/FilmiaListHeader";
import { FilmiaFichas } from "@/components/filmia-lists/detail/FilmiaFichas";
import { FilmiaListMenuButton } from "@/components/filmia-lists/detail/FilmiaListMenu";
import { FollowButton } from "@/components/filmia-lists/follow/FollowButton";
import { isAdmin } from "@/lib/admin";
import { FILMIA_LISTS_ADMIN_HREF, attributionLabel } from "@/lib/filmia-lists/core";
import { isFollowingFilmiaList, markFilmiaListSeen } from "@/lib/filmia-lists/follow";
import { getFilmiaListForUser } from "@/lib/filmia-lists/read";
import { getLiveSessionUser, requireUserId } from "@/lib/session";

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
    // `isolate`: the phone's page light (fixed, behind) sits over the body's colour, under the content.
    <div className="relative isolate space-y-5 sm:space-y-6" data-filmia-list={list.slug}>
      <FilmiaListHeader
        list={list}
        nav={
          <>
            {/* Back to where they came from (Inicio, Listas, a ficha…); Listas on a direct link. */}
            <div className="flex min-w-0 flex-1">
              <BackButton fallback={{ href: "/listas", label: "Listas" }} className="min-w-0 !shrink" />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <FollowButton slug={list.slug} following={following} />
              {/* The phone keeps the list's other actions in «⋯» (Todas a Quiero ver, compartir…). */}
              <FilmiaListMenuButton />
            </div>
          </>
        }
      />
      <FilmiaFichas
        slug={list.slug}
        items={list.items}
        hasPlatforms={list.hasPlatforms}
        editHref={editHref}
        list={{ name: list.name, attribution: attributionLabel(list), description: list.description, following }}
      />
    </div>
  );
}
