"use client";

import Link from "next/link";
import { useRef } from "react";
import { ImdbBadge } from "@/components/ImdbBadge";
import { OriginalTitle } from "@/components/OriginalTitle";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { OpeningLight } from "@/components/tmdb-search/OpeningLight";
import { SharedPoster } from "@/components/SharedPoster";
import {
  searchPosterKey,
  type SearchRowLog,
  type SearchRowStatus,
  type SearchRowWiring,
} from "@/components/tmdb-search/SearchResultRow";
import { useHoldMenu } from "@/components/tmdb-search/useHoldMenu";
import { BookmarkIcon, CheckIcon, LaurelIcon, MoonIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import { formatRuntime, formatStarScore, TITLE_KIND_LABEL } from "@/lib/labels";
import { clipToMatch, markMatch, originalTitleMatch, searchPlatformOf, type MatchPart } from "@/lib/search-match";
import type { SearchResultFacts } from "@/lib/search-result-facts";
import type { TmdbCatalogResult } from "@/lib/tmdb";
import { diaryDayLabel } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/** A title with what was typed marked in it. */
export const MatchText = ({ parts }: { parts: MatchPart[] }) => (
  <>
    {parts.map((part, index) =>
      part.match ? (
        <mark key={index} className="buscar-marca">
          {part.text}
        </mark>
      ) : (
        <span key={index}>{part.text}</span>
      ),
    )}
  </>
);

/**
 * Under a title: the original one with the match marked when that is where the words matched
 * («…Autobahnpolizei»), else the plain original title when it differs.
 */
export const SearchOriginalTitle = ({
  result,
  query,
  clip = false,
  className,
}: {
  result: Pick<TmdbCatalogResult, "name" | "originalName">;
  query: string;
  /** One short line (a tile): start at the word that holds the match. */
  clip?: boolean;
  className?: string;
}) => {
  const matched = originalTitleMatch({ name: result.name, originalName: result.originalName ?? null }, query);
  if (!matched) {
    return clip ? null : <OriginalTitle name={result.name} originalName={result.originalName} className={className} />;
  }
  return (
    <span className={cn("block truncate italic", className)} data-original-title>
      <span className="sr-only">Título original: </span>
      <MatchText parts={clip ? clipToMatch(matched) : matched} />
    </span>
  );
};

/** «En MUBI · la tienes», with the service's logo; dim when it is not one of yours. */
export const SearchPlatformLine = ({ facts, className }: { facts: SearchResultFacts | null; className?: string }) => {
  const where = searchPlatformOf(facts);
  if (!where) {
    return null;
  }
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5 text-sm leading-5", className)} data-search-platform={where.mine ? "mine" : "other"}>
      {where.platform ? (
        <PlatformLogo platform={where.platform} size={18} className={cn("shrink-0 rounded-[5px]", !where.mine && "opacity-60 grayscale")} />
      ) : null}
      <span className="min-w-0 text-paper/75">
        <span className={cn(where.mine && "font-semibold text-paper")}>En {where.name}</span>
        {where.mine ? " · la tienes" : null}
      </span>
    </span>
  );
};

/**
 * Everything Buscar knows about a title, in lines: «año · tipo · género · duración», IMDb and
 * «Para ti» (or your rating), the award, and where it streams. The best result's card and the
 * hold sheet show it whole; a wall tile only has room for a part.
 */
export const SearchFactsBlock = ({
  result,
  facts,
  className,
}: {
  result: Pick<TmdbCatalogResult, "year" | "kind">;
  facts: SearchResultFacts | null;
  className?: string;
}) => {
  const meta = [
    result.year ? String(result.year) : null,
    TITLE_KIND_LABEL[result.kind],
    facts?.genre ?? null,
    // «2 h 49 min» stays in one piece when the line wraps.
    formatRuntime(facts?.runtimeMinutes ?? null)?.replaceAll(" ", "\u00a0"),
  ].filter(Boolean);
  const mine = facts?.watched?.rating ?? null;
  return (
    <span className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-sm leading-5 text-paper/80">{meta.join(" · ")}</span>
      {facts?.pending ? (
        <span className="flex h-5 items-center gap-1.5" aria-hidden="true">
          <span className="shimmer inline-block h-3 w-12 rounded-full" />
          <span className="shimmer inline-block h-3 w-20 rounded-full" />
        </span>
      ) : facts && (facts.imdbRating != null || mine != null) ? (
        <span className="flex min-h-5 min-w-0 flex-wrap items-center gap-x-2">
          <ImdbBadge rating={facts.imdbRating} compact />
          {mine != null ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-star">
              ★ {formatStarScore(mine)}
              <span className="font-normal text-paper/75">tu nota</span>
            </span>
          ) : null}
        </span>
      ) : null}
      {facts?.awardLabel ? (
        <span className="inline-flex items-center gap-1 text-sm leading-5 text-paper">
          <LaurelIcon />
          {facts.awardLabel}
        </span>
      ) : null}
      <SearchPlatformLine facts={facts} />
    </span>
  );
};


/** The tile's corner under the poster: where it lives in your Filmia. */
const TileStatus = ({
  status,
  facts,
  pinned,
  loggedOn,
}: {
  status: SearchRowStatus;
  facts: SearchResultFacts | null;
  pinned: boolean;
  loggedOn?: string | null;
}) => {
  if (loggedOn !== undefined) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-paper">
        <CheckIcon size={14} />
        <span className="sr-only">Registrada · {diaryDayLabel(loggedOn)}</span>
      </span>
    );
  }
  if (status === "watched") {
    const rating = facts?.watched?.rating ?? null;
    return rating != null ? (
      <span className="shrink-0 font-semibold text-star">
        <span className="sr-only">Tu nota: </span>★ {formatStarScore(rating)}
      </span>
    ) : (
      <span className="shrink-0 text-paper">Vista</span>
    );
  }
  if (pinned) {
    return (
      <span className="shrink-0 text-paper" data-search-pinned>
        <MoonIcon size={14} />
        <span className="sr-only">Esta noche</span>
      </span>
    );
  }
  if (status === "watchlist") {
    return (
      <span className="shrink-0 text-paper">
        <BookmarkIcon size={14} />
        <span className="sr-only">En Quiero ver</span>
      </span>
    );
  }
  return null;
};

type SearchPosterTileProps = {
  result: TmdbCatalogResult;
  titleId: string | null;
  status: SearchRowStatus;
  facts: SearchResultFacts | null;
  href: string;
  /** What was typed: marked in the title, or in the original title when the match is there. */
  query: string;
  onOpen?: SearchRowWiring["onOpen"];
  onMenu?: SearchRowWiring["onMenu"];
  /** Diario mode: the check that logs this title on the day. */
  log?: SearchRowLog | null;
  pinned?: boolean;
  /** The first posters of the wall are the page's LCP. */
  priority?: boolean;
};

/**
 * One result of Buscar's poster wall (FIL-I98): the poster with its IMDb and the platform it
 * streams on, then the title with what was typed marked. The whole tile is the link to the ficha
 * and the poster flies there; holding it lifts the poster and opens the sheet with the rest.
 */
export const SearchPosterTile = ({
  result,
  titleId,
  status,
  facts,
  href,
  query,
  onOpen,
  onMenu,
  log = null,
  pinned = false,
  priority = false,
}: SearchPosterTileProps) => {
  const posterRef = useRef<HTMLSpanElement>(null);
  // The poster lifts, not the whole tile: the sheet anchors to it.
  const { ref, holdProps } = useHoldMenu(
    result,
    onMenu ? (held, anchor, via) => onMenu(held, posterRef.current?.getBoundingClientRect() ?? anchor, via) : undefined,
  );
  const where = searchPlatformOf(facts);

  const link = (
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      data-search-row={`${result.kind}:${result.tmdbId}`}
      onClick={() => onOpen?.(result)}
      {...holdProps}
      className={cn("group press-scale flex min-w-0 flex-col rounded-[10px] select-none [-webkit-touch-callout:none]", focusRing)}
    >
      <span ref={posterRef} className="buscar-poster">
        <SharedPoster titleId={searchPosterKey(result, titleId)}>
          {result.posterPath ? (
            <PosterImage
              name={result.name}
              posterPath={result.posterPath}
              sizes="(min-width: 64rem) 160px, (min-width: 40rem) 22vw, 31vw"
              responsive
              priority={priority}
            />
          ) : (
            <span className="buscar-sin-poster" aria-hidden="true">
              {result.name}
            </span>
          )}
        </SharedPoster>
        <OpeningLight />
        {facts?.imdbRating != null ? (
          <span className="absolute top-1.5 left-1.5 inline-flex h-5 items-center rounded-md bg-canvas/75 px-1">
            <ImdbBadge rating={facts.imdbRating} compact />
          </span>
        ) : null}
        {where ? (
          <span className="buscar-franja" data-search-platform={where.mine ? "mine" : "other"}>
            {where.platform ? (
              <PlatformLogo platform={where.platform} size={16} className={cn("shrink-0 rounded-[4px]", !where.mine && "opacity-60 grayscale")} />
            ) : null}
            <span className={cn("truncate", where.mine ? "font-semibold text-white" : "font-medium text-paper/75")}>
              <span className="sr-only">En </span>
              {where.name}
            </span>
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 line-clamp-2 font-serif text-sm leading-[1.286] text-pretty break-words text-paper">
        <MatchText parts={markMatch(result.name, query)} />
      </span>
      <SearchOriginalTitle result={result} query={query} clip className="font-serif text-sm leading-[1.286] text-paper/75" />
      <span className="mt-0.5 flex items-center justify-between gap-1.5 text-sm leading-[1.286] text-paper/68">
        {/* Three posters a row: only a series says so, and the year always fits. */}
        <span className="truncate">
          {result.year}
          {result.kind === "SERIES" ? `${result.year ? " · " : ""}${TITLE_KIND_LABEL.SERIES}` : <span className="sr-only"> {TITLE_KIND_LABEL[result.kind]}</span>}
        </span>
        <TileStatus status={status} facts={facts} pinned={pinned} loggedOn={log?.logged ? log.date : undefined} />
      </span>
    </Link>
  );

  if (!log) {
    return link;
  }
  // Diario: the check floats over the poster's corner (a button cannot live inside the link).
  const day = diaryDayLabel(log.date);
  return (
    <span className="relative block">
      {link}
      <button
        type="button"
        aria-label={log.logged ? `Registrada · ${day}` : `Registrar vista · ${day}`}
        aria-pressed={log.logged}
        disabled={log.logged || log.pending}
        onClick={log.onLog}
        data-search-log={log.logged ? "done" : log.pending ? "pending" : "ready"}
        className={cn(
          "vidrio press-scale absolute top-1 right-1 flex size-11 items-center justify-center backdrop-blur",
          log.logged ? "vidrio-elegido" : "bg-[#14181d]/70",
          log.pending && "animate-pulse",
          focusRing,
        )}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5 9.5-10" />
        </svg>
      </button>
    </span>
  );
};
