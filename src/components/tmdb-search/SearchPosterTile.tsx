"use client";

import Link from "next/link";
import { useRef } from "react";
import { AffinityChip } from "@/components/affinity/AffinityChip";
import { ImdbBadge } from "@/components/ImdbBadge";
import { OriginalTitle } from "@/components/OriginalTitle";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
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
    <span className={cn("flex min-w-0 items-center gap-1.5 text-[13px] leading-5", className)} data-search-platform={where.mine ? "mine" : "other"}>
      {where.platform ? (
        <PlatformLogo platform={where.platform} size={18} className={cn("shrink-0 rounded-[5px]", !where.mine && "opacity-60 grayscale")} />
      ) : null}
      <span className={cn("truncate", where.mine ? "font-semibold text-paper" : "text-paper/75")}>En {where.name}</span>
      {where.mine ? <span className="shrink-0 text-paper/75">· la tienes</span> : null}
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
    formatRuntime(facts?.runtimeMinutes ?? null),
  ].filter(Boolean);
  const mine = facts?.watched?.rating ?? null;
  return (
    <span className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="truncate text-[13px] leading-5 text-paper/80">{meta.join(" · ")}</span>
      {facts?.pending ? (
        <span className="flex h-5 items-center gap-1.5" aria-hidden="true">
          <span className="shimmer inline-block h-3 w-12 rounded-full" />
          <span className="shimmer inline-block h-3 w-20 rounded-full" />
        </span>
      ) : facts && (facts.imdbRating != null || mine != null || facts.affinity) ? (
        <span className="flex h-5 min-w-0 items-center gap-2 overflow-hidden">
          <ImdbBadge rating={facts.imdbRating} compact />
          {mine != null ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-star">
              ★ {formatStarScore(mine)}
              <span className="font-normal text-paper/75">tu nota</span>
            </span>
          ) : facts.affinity ? (
            <AffinityChip
              level={facts.affinity.level}
              label={facts.affinity.label}
              lowConfidence={facts.affinity.lowConfidence}
              className="min-w-0"
            />
          ) : null}
        </span>
      ) : null}
      {facts?.awardLabel ? (
        <span className="inline-flex items-center gap-1 text-xs leading-5 text-star">
          <LaurelIcon />
          {facts.awardLabel}
        </span>
      ) : null}
      <SearchPlatformLine facts={facts} />
    </span>
  );
};

const DOTS = { alta: 3, media: 2, baja: 1 } as const;

/** The tile's corner under the poster: where it lives in your Filmia, else how close it is to your taste. */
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
      <span className="inline-flex shrink-0 items-center gap-1 text-success">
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
  if (facts?.affinity) {
    return (
      <span
        className="affinity-chip shrink-0"
        data-level={facts.affinity.level}
        data-low-confidence={facts.affinity.lowConfidence ? "true" : undefined}
        title={facts.affinity.label}
      >
        <span className="affinity-dots" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <i key={index} className={index < DOTS[facts.affinity!.level] ? "is-on" : undefined} />
          ))}
        </span>
        <span className="sr-only">{facts.affinity.label}</span>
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
      <span className="mt-1.5 line-clamp-2 font-serif text-[13.5px] leading-[17px] text-pretty break-words text-paper">
        <MatchText parts={markMatch(result.name, query)} />
      </span>
      <SearchOriginalTitle result={result} query={query} clip className="font-serif text-xs leading-4 text-paper/75" />
      <span className="mt-0.5 flex items-center justify-between gap-1.5 text-xs leading-4 text-paper/68">
        <span className="truncate">{[result.year ? String(result.year) : null, TITLE_KIND_LABEL[result.kind]].filter(Boolean).join(" · ")}</span>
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
          "press-scale absolute top-1.5 right-1.5 flex size-10 items-center justify-center rounded-full transition-[background-color,color] duration-[var(--duration-hover)]",
          log.logged ? "bg-success text-ink" : "bg-canvas/70 text-success backdrop-blur hover:bg-canvas/85",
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
