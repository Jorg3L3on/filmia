"use client";

import type { ReactNode } from "react";
import { AffinityChip } from "@/components/affinity/AffinityChip";
import { ImdbBadge } from "@/components/ImdbBadge";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { SharedPoster } from "@/components/SharedPoster";
import { LaurelIcon } from "@/components/watchlist/icons";
import { OriginalTitle } from "@/components/OriginalTitle";
import { cn } from "@/lib/cn";
import { formatRuntime, formatStarScore, PLATFORM_SERVICE_LABEL, TITLE_KIND_LABEL } from "@/lib/labels";
import type { SearchAddDestination, SearchPendingAction } from "@/components/tmdb-search/search-actions";
import type { SearchMenuVia } from "@/components/tmdb-search/SearchRowMenu";
import type { SearchResultFacts } from "@/lib/search-result-facts";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { diaryDayLabel } from "@/lib/title-preview";

/** Where the title already is in the user's Filmia. */
export type SearchRowStatus = "watched" | "watchlist" | null;

/**
 * Diario mode (FIL-I22-3): a 40 px check on the result logs the viewing on
 * `date` without opening the ficha; `logged` once it did here.
 */
export type SearchRowLog = {
  date: string | null;
  logged: boolean;
  pending: boolean;
  onLog: () => void;
};

/** How Buscar wires every row (results, filmographies): where it goes, what holding it does. */
export type SearchRowWiring = {
  hrefFor: (result: TmdbCatalogResult, titleId: string | null) => string;
  onOpen: (result: TmdbCatalogResult) => void;
  onMenu: (result: TmdbCatalogResult, anchor: DOMRect, via: SearchMenuVia) => void;
  factsFor?: (result: TmdbCatalogResult) => SearchResultFacts | null;
  /** Diario mode: the check for each row (null outside Diario). */
  logFor?: (result: TmdbCatalogResult) => SearchRowLog | null;
  /** The title pinned for tonight, so its row says «Esta noche». */
  pinnedTitleId?: string | null;
  /** The person view's buttons (FIL-99): tonight, Quiero ver on and off, «Vista». */
  onPinTonight?: (result: TmdbCatalogResult) => void;
  onAdd?: (result: TmdbCatalogResult, destination: SearchAddDestination) => void;
  onRemoveWatchlist?: (result: TmdbCatalogResult) => void;
  /** What is being saved for this title right now. */
  savingFor?: (result: TmdbCatalogResult) => SearchPendingAction | null;
};

/** Poster key for the morph: the local title, else the film (the ficha preview uses the same). */
export const searchPosterKey = (result: Pick<TmdbCatalogResult, "kind" | "tmdbId">, titleId?: string | null) =>
  titleId && !titleId.startsWith("pending:") ? titleId : `tmdb-${result.kind}-${result.tmdbId}`;

/** The row's content; the menu's lifted copy reuses it without the link or the morph. */
export const SearchResultRowBody = ({
  result,
  titleId,
  detail,
  status = null,
  facts = null,
  loggedOn,
  pinned = false,
  chevron = true,
  morph = false,
  priority = false,
}: {
  result: TmdbCatalogResult;
  /** Local title id: the poster flies to the ficha (SharedPoster) when set. */
  titleId?: string | null;
  /** Extra meta after «año · tipo» (e.g. the character in a cast filmography). */
  detail?: ReactNode;
  status?: SearchRowStatus;
  /** IMDb, award, runtime and platform from the shared Catalog (FIL-I8-4); `pending` while it fills. */
  facts?: SearchResultFacts | null;
  /** Tonight's pin (FIL-I22-5): the row says «Esta noche» without opening the menu. */
  pinned?: boolean;
  /** The first rows of a list: their posters are the page's LCP (FIL-I44-20). */
  priority?: boolean;
  /** Diario: the day this row was just logged on (null = today); the pill says «Registrada · día». */
  loggedOn?: string | null;
  /** The trailing chevron; Diario rows put their check button there instead. */
  chevron?: boolean;
  morph?: boolean;
}) => {
  const poster = (
    <PosterImage
      name={result.name}
      posterPath={result.posterPath}
      sizes="56px"
      tmdbSize="w185"
      className="rounded-poster"
      priority={priority}
    />
  );
  const meta = [
    result.year ? String(result.year) : null,
    formatRuntime(facts?.runtimeMinutes ?? null),
    TITLE_KIND_LABEL[result.kind],
    facts?.genre ?? null,
  ].filter(Boolean);

  return (
    <>
      <span className="relative w-14 shrink-0">
        <span className="block overflow-hidden rounded-poster shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition-[filter] duration-[var(--duration-hover)] group-hover:brightness-110">
          <SharedPoster titleId={searchPosterKey(result, titleId)} share={morph}>
            {poster}
          </SharedPoster>
        </span>
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span
          className="line-clamp-2 font-serif text-[17px] leading-snug text-pretty break-words text-paper"
        >
          {result.name}
        </span>
        <OriginalTitle name={result.name} originalName={result.originalName} className="text-xs text-mist" />
        <span className="block truncate text-[13px] text-fog">
          {meta.join(" · ")}
          {detail ? <> · {detail}</> : null}
        </span>
        <SearchFactsLine facts={facts} />
        {loggedOn !== undefined ? (
          <LibraryPill status="watched" label={`Registrada · ${diaryDayLabel(loggedOn)}`} />
        ) : pinned ? (
          <TonightPill />
        ) : status ? (
          <LibraryPill status={status} />
        ) : null}
      </span>
      {chevron ? (
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0 text-faint transition-[transform,color] duration-[var(--duration-hover)] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      ) : null}
    </>
  );
};

/**
 * Row A's data line, in two lines since FIL-I22-2 (línea A «Dos renglones»):
 * (1) IMDb · «Para ti» or your rating; (2) laurel + the whole award · platform.
 * A line only when it has something, so a row grows 16 px per line and
 * nothing is ever cut mid-word («1 Ós»). Nothing without data (the ficha says
 * «Aún sin calificación»; a row stays quiet). While the Catalog fills, two
 * pills hold one line's height so nothing jumps.
 */
const SearchFactsLine = ({ facts }: { facts: SearchResultFacts | null }) => {
  if (!facts) {
    return null;
  }
  if (facts.pending) {
    return (
      <span className="flex h-4 items-center gap-1.5" aria-hidden="true">
        <span className="shimmer inline-block h-3 w-12 rounded-full" />
        <span className="shimmer inline-block h-3 w-16 rounded-full" />
      </span>
    );
  }
  const first: ReactNode[] = [];
  const second: ReactNode[] = [];
  if (facts.imdbRating != null) {
    first.push(<ImdbBadge key="imdb" rating={facts.imdbRating} compact />);
  }
  // «Para ti» (FIL-I9): a watched film shows your rating, never a prediction.
  if (facts.watched?.rating != null) {
    first.push(
      <span key="mine" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-star">
        ★ {formatStarScore(facts.watched.rating)}
        <span className="font-normal text-fog">tu nota</span>
      </span>,
    );
  } else if (facts.affinity) {
    first.push(
      <AffinityChip
        key="affinity"
        level={facts.affinity.level}
        label={facts.affinity.label}
        lowConfidence={facts.affinity.lowConfidence}
        className="shrink-0"
      />,
    );
  }
  if (facts.awardLabel) {
    second.push(
      <span key="award" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-star">
        <LaurelIcon />
        {facts.awardLabel}
      </span>,
    );
  }
  // Yours first (FIL-I30-2): the logo and name of the one of your platforms it streams on.
  if (facts.minePlatform) {
    second.push(
      <span key="platform" className="inline-flex min-w-0 items-center gap-1 text-xs text-paper/90">
        <PlatformLogo platform={facts.minePlatform} size={14} className="rounded-[3px]" />
        <span className="truncate">{PLATFORM_SERVICE_LABEL[facts.minePlatform]}</span>
      </span>,
    );
  } else if (facts.platform) {
    second.push(
      <span key="platform" className="min-w-0 truncate text-xs text-paper/75">
        {facts.platform}
      </span>,
    );
  }
  if (first.length === 0 && second.length === 0) {
    return null;
  }
  return (
    <span className="block" data-search-facts={second.length > 0 ? "2" : "1"}>
      {first.length > 0 ? <FactsRow bits={first} /> : null}
      {second.length > 0 ? <FactsRow bits={second} /> : null}
    </span>
  );
};

/** One 16 px line of facts, « · » between them; only the last one may truncate. */
const FactsRow = ({ bits }: { bits: ReactNode[] }) => (
  <span className="flex h-4 min-w-0 items-center gap-1.5 overflow-hidden">
    {bits.map((bit, index) => (
      <span key={index} className={cn("inline-flex items-center gap-1.5", index === bits.length - 1 ? "min-w-0" : "shrink-0")}>
        {index > 0 ? <span className="text-xs text-faint" aria-hidden="true">·</span> : null}
        {bit}
      </span>
    ))}
  </span>
);

/** «Esta noche» (FIL-I22-5): the row knows it is pinned for tonight, moon and all. */
const TonightPill = () => (
  <span
    data-search-pinned
    className="mt-0.5 inline-flex h-6 items-center gap-1.5 rounded-full bg-accent/15 px-2.5 text-xs font-medium text-accent-hover"
  >
    <svg viewBox="0 0 24 24" className="size-3" fill="currentColor" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
    </svg>
    Esta noche
  </span>
);

/** «En Quiero ver» (accent) or «La viste» (success): where it already is; Diario says «Registrada · día». */
const LibraryPill = ({ status, label }: { status: Exclude<SearchRowStatus, null>; label?: string }) => (
  <span
    className={cn(
      "mt-0.5 inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
      status === "watchlist" ? "bg-accent/15 text-accent-hover" : "bg-success-well text-success",
    )}
  >
    <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {status === "watchlist" ? (
        <path fill="currentColor" d="M7 4.5h10.5a1 1 0 0 1 1 1V20L12.25 16.5 6 20V5.5a1 1 0 0 1 1-1Z" />
      ) : (
        <path d="m5 12 5 5 9-10" />
      )}
    </svg>
    {label ?? (status === "watchlist" ? "En Quiero ver" : "La viste")}
  </span>
);
