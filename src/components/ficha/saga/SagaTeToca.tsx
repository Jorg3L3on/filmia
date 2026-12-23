import { and, eq, sql } from "drizzle-orm";
import { Suspense, type ReactNode } from "react";
import { catalog, db, listItems, lists, titles } from "@/db";
import { TitleKind } from "@/db/enums";
import { upsertTitleFromTmdbForUser } from "@/lib/add-title-from-tmdb";
import { formatRuntime } from "@/lib/labels";
import { WATCHLIST_SLUG } from "@/lib/lists";
import type { Saga, SagaPart } from "@/lib/saga";
import type { SagaNext } from "@/lib/saga/look-core";
import { requireUserId } from "@/lib/session";
import { removeFromWatchlistFor } from "@/lib/title-writes";
import { getTmdbDetails, isTmdbConfigured } from "@/lib/tmdb";
import { cn } from "@/lib/cn";
import { eyebrowClass, wellClass } from "@/lib/ui";
import SagaTeTocaButton from "./SagaTeTocaButton";

/**
 * «Te toca» (FIL-IDEA39, step 3): the part you are missing nearest this one
 * (`sagaNextPart`), «Después de esta» or «Antes de esta», its year and
 * runtime, where to see it in Mexico (the same chip as the timeline) and a
 * Quiero ver button that toggles in place; «Completaste la saga» when you
 * watched them all. On desktop it sits left of the timeline: the shelf switches
 * to two columns only when this block renders an element carrying
 * `data-saga-te-toca`. The runtime and the button's first state stream behind
 * their own Suspense, so the block never waits for them.
 */
export type SagaTeTocaProps = {
  saga: Saga;
  next: SagaNext;
  where: ReactNode;
};

const blockClass = cn(wellClass, "mb-4 p-4 lg:sticky lg:top-24 lg:mb-0");

export default function SagaTeToca({ saga, next, where }: SagaTeTocaProps) {
  if (next.kind === "only-this") {
    return null;
  }
  if (next.kind === "complete") {
    return (
      <aside className={blockClass} data-saga-te-toca="complete" aria-label="Te toca">
        <p className={eyebrowClass}>Te toca</p>
        <p className="mt-2 font-serif text-lg leading-tight text-paper">Completaste la saga</p>
        <p className="mt-1 text-sm text-fog">
          Viste {saga.parts.length === 2 ? "las dos" : `las ${saga.parts.length}`} películas.
        </p>
      </aside>
    );
  }
  const { part, direction } = next;
  const lead = direction === "after" ? "Después de esta" : "Antes de esta";
  return (
    <aside className={blockClass} data-saga-te-toca={direction} aria-label="Te toca">
      <p className={eyebrowClass}>Te toca</p>
      <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-accent" data-saga-te-toca-lead>
        {lead} · parte {part.part}
      </p>
      <p className="mt-1 font-serif text-lg leading-tight text-paper text-balance">{part.name}</p>
      <p className="mt-1 text-sm text-fog" data-saga-te-toca-facts>
        {part.year ?? "Sin fecha"}
        <Suspense fallback={null}>
          <PartRuntime tmdbId={part.tmdbId} />
        </Suspense>
      </p>
      {where ? <div className="mt-2" data-saga-te-toca-where>{where}</div> : null}
      <div className="mt-3">
        <Suspense fallback={<SagaTeTocaButton part={partSnapshot(part)} initial={false} action={toggleSagaWatchlist} />}>
          <PartButton part={part} />
        </Suspense>
      </div>
    </aside>
  );
}

export type SagaTeTocaSnapshot = Pick<SagaPart, "tmdbId" | "name" | "originalName" | "year" | "posterPath">;

const partSnapshot = (part: SagaPart): SagaTeTocaSnapshot => ({
  tmdbId: part.tmdbId,
  name: part.name,
  originalName: part.originalName,
  year: part.year,
  posterPath: part.posterPath,
});

/** The part's runtime: the catalog's when someone saved it, else TMDB's (cached). */
const PartRuntime = async ({ tmdbId }: { tmdbId: number }) => {
  const minutes = await partRuntime(tmdbId).catch(() => null);
  const label = formatRuntime(minutes);
  return label ? <> · {label}</> : null;
};

const partRuntime = async (tmdbId: number) => {
  const row = await db.query.catalog.findFirst({
    where: and(eq(catalog.tmdbId, tmdbId), eq(catalog.kind, TitleKind.MOVIE)),
    columns: { runtimeMinutes: true },
  });
  if (row?.runtimeMinutes) {
    return row.runtimeMinutes;
  }
  if (!isTmdbConfigured()) {
    return null;
  }
  return (await getTmdbDetails(tmdbId, TitleKind.MOVIE)).runtimeMinutes;
};

/** Your own Title for a part, and whether it sits in your Quiero ver. */
export const ownPart = async (userId: string, tmdbId: number) => {
  const [owned] = await db
    .select({ titleId: titles.id })
    .from(titles)
    .innerJoin(catalog, eq(titles.catalogId, catalog.id))
    .where(and(eq(titles.userId, userId), eq(catalog.tmdbId, tmdbId), eq(catalog.kind, TitleKind.MOVIE)))
    .limit(1);
  const [queued] = await db
    .select({ catalogId: listItems.catalogId })
    .from(listItems)
    .innerJoin(lists, eq(listItems.listId, lists.id))
    .innerJoin(catalog, eq(listItems.catalogId, catalog.id))
    .where(
      and(
        eq(lists.userId, userId),
        eq(lists.slug, WATCHLIST_SLUG),
        eq(catalog.tmdbId, tmdbId),
        eq(catalog.kind, TitleKind.MOVIE),
      ),
    )
    .limit(1);
  return { titleId: owned?.titleId ?? null, inWatchlist: Boolean(queued) };
};

const PartButton = async ({ part }: { part: SagaPart }) => {
  const userId = await requireUserId();
  const own = await ownPart(userId, part.tmdbId).catch(() => ({ inWatchlist: false }));
  return <SagaTeTocaButton part={partSnapshot(part)} initial={own.inWatchlist} action={toggleSagaWatchlist} />;
};

const NAME_MAX = 300;

/**
 * Puts the part in your Quiero ver (`on`) or takes it out. Callable with any
 * arguments, so the snapshot is checked and only used to create the catalog
 * row when nobody saved the film yet. Answers the state it left.
 */
async function toggleSagaWatchlist(part: SagaTeTocaSnapshot, on: boolean): Promise<{ ok: boolean; inWatchlist: boolean }> {
  "use server";
  const userId = await requireUserId();
  const tmdbId = Number(part?.tmdbId);
  const name = typeof part?.name === "string" ? part.name.trim().slice(0, NAME_MAX) : "";
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return { ok: false, inWatchlist: !on };
  }
  try {
    if (on) {
      const added = await upsertTitleFromTmdbForUser(userId, {
        tmdbId,
        kind: TitleKind.MOVIE,
        name,
        originalName: typeof part.originalName === "string" ? part.originalName.slice(0, NAME_MAX) : null,
        year: Number.isInteger(part.year) ? part.year : null,
        posterPath: typeof part.posterPath === "string" ? part.posterPath.slice(0, NAME_MAX) : null,
        destination: "watchlist",
      });
      return { ok: added.ok, inWatchlist: added.ok };
    }
    const own = await ownPart(userId, tmdbId);
    if (own.titleId) {
      await removeFromWatchlistFor(userId, own.titleId);
      await dropIfEmpty(userId, own.titleId).catch(() => undefined);
    }
    return { ok: true, inWatchlist: false };
  } catch {
    return { ok: false, inWatchlist: !on };
  }
}

/**
 * Undoing Quiero ver must not leave a Title with nothing on it (FIL-I8-6's
 * «limbo»): the button made it, so it goes when it is not watched, rated,
 * reviewed, in a list or used by Hoy. The shared Catalog row stays.
 */
export const dropIfEmpty = (userId: string, titleId: string) =>
  db.execute(sql`
    delete from "Title" t
    where t.id = ${titleId}
      and t."userId" = ${userId}
      and t."watchedAt" is null
      and t.rating is null
      and t."impliedRating" is null
      and (t.review is null or btrim(t.review) = '')
      and t.platform is null
      and t."seriesStatus" is null
      and not exists (
        select 1 from "ListItem" li join "List" l on l.id = li."listId"
        where li."catalogId" = t."catalogId" and l."userId" = t."userId"
      )
      and not exists (select 1 from "TonightPick" tp where tp."titleId" = t.id)
      and not exists (select 1 from "PickEvent" pe where pe."titleId" = t.id)
  `);
