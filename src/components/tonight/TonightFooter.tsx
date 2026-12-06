"use client";

import Link from "next/link";
import { useTonight } from "@/components/tonight/TonightContext";
import { TonightNightLine } from "@/components/tonight/TonightNightLine";
import { nightLineFor } from "@/lib/tonight/night-line";
import { OriginalTitle } from "@/components/OriginalTitle";
import { PlatformLogo } from "@/components/PlatformLogo";
import type { CoverflowTitle } from "@/components/coverflow/types";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL, TITLE_KIND_LABEL } from "@/lib/labels";
import { deckAvailabilityPlatform, providerDisplayName } from "@/lib/streaming-platforms";
import { formatRuntimeShort } from "@/lib/tonight/time";
import { endsAtLabel } from "@/lib/tonight/double-feature";
import { reasonPerson } from "@/lib/watchlist-credits";
import { buildPersonSearchHref } from "@/lib/person-filmography";
import { focusRing, personLinkClass } from "@/lib/ui";

type TonightFooterProps = {
  title: CoverflowTitle;
  className?: string;
};

/** Esta noche card footer: title, meta, the «why» pill and the decision chips. */
export const TonightFooter = ({ title, className }: TonightFooterProps) => {
  const tonight = title.tonight;
  const sala = useTonight();
  if (title.closing || title.portal) {
    // The closing card (FIL-I21-6) and the door cards (FIL-I26-3) say everything on their face.
    return null;
  }
  const genreNames = (title.genres ?? []).map((genre) => genre.name).filter(Boolean).slice(0, 3);
  const metaParts: string[] = [];
  if (title.year) {
    metaParts.push(String(title.year));
  }
  if (title.kind === "SERIES") {
    metaParts.push(TITLE_KIND_LABEL.SERIES);
  }
  metaParts.push(...(genreNames.length > 0 ? genreNames : [TITLE_KIND_LABEL[title.kind]]));

  const platform = deckAvailabilityPlatform(title);
  const platformLabel = platform
    ? PLATFORM_SERVICE_LABEL[platform]
    : (title.flatrateProviders?.[0] ? providerDisplayName(title.flatrateProviders[0]) : null);
  const runtime = formatRuntimeShort(tonight?.runtimeMinutes ?? null);
  const headline = tonight?.headline[0] ?? null;
  const headlinePerson = reasonPerson(headline, tonight?.leads ?? []);
  // By day the chip is just the runtime: «acaba 15:31» only means something at night.
  const night = (sala?.dayPart ?? "noche") === "noche";
  // The night line (FIL-I21-5) draws the fit when it informs; then the chip is just the runtime.
  const nightLine = sala?.now
    ? nightLineFor({
        runtimeMinutes: tonight?.runtimeMinutes ?? null,
        kind: title.kind === "SERIES" ? "SERIES" : "MOVIE",
        fit: tonight?.fit ?? null,
        night,
        now: sala.now,
      })
    : null;
  const overflow = nightLine?.state === "over-long";
  // «Termina HH:MM» (FIL-I46-2): unless the night line already draws where the film ends.
  const lineShowsEnd = nightLine?.state === "fits" || nightLine?.state === "over" || nightLine?.state === "past";
  const endsAt = lineShowsEnd || overflow ? null : endsAtLabel(sala?.now ?? null, tonight?.runtimeMinutes);
  // Short phones (≤ 740 px tall) find «Sesión doble» in the card's «···» menu instead.
  const second = sala?.doubleFeatureFor?.(title) ?? null;
  const recommended = tonight?.source === "reco";
  const recoSaved = Boolean(recommended && tonight?.reco?.saved);

  return (
    <div className={cn("tonight-footer mx-auto flex w-full max-w-xl flex-col items-center gap-2 text-center", className)}>
      <div key={title.id} className="tonight-title-in space-y-1 px-2">
        {tonight?.pinned ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent">
            Tu elección de esta noche
          </p>
        ) : recommended ? (
          <p className="reco-eyebrow">
            {recoSaved ? "Ya está en Quiero ver" : "Recomendada · no está en Quiero ver"}
            {/* The one door from Hoy into Para ti (FIL-I60-6). */}
            <span aria-hidden="true"> · </span>
            <Link
              href="/para-ti"
              className={cn("reco-more-like underline decoration-current/40 underline-offset-2 hover:decoration-current", focusRing)}
              data-more-like
            >
              Más como esto
            </Link>
          </p>
        ) : null}
        <h2 className="tonight-title font-serif text-[1.55rem] font-semibold leading-tight text-paper sm:text-3xl md:text-4xl">
          {recommended ? (
            <button
              type="button"
              onClick={() => sala?.onOpenReco(title)}
              className={cn("text-inherit hover:text-accent", focusRing)}
            >
              {title.name}
            </button>
          ) : (
            <Link
              href={`/titulos/${title.id}`}
              onClick={() => sala?.onOpened(title)}
              className={cn("hover:text-accent", focusRing)}
            >
              {title.name}
            </Link>
          )}
        </h2>
        <OriginalTitle
          name={title.name}
          originalName={title.originalName}
          className="tonight-original -mt-0.5 text-[13px] text-paper/70"
        />
        <p className="tonight-meta text-[13px] font-medium text-paper/85 sm:text-sm">
          {metaParts.map((part, index) => (
            <span key={`${part}-${index}`}>
              {index > 0 ? <span className="text-paper/70"> · </span> : null}
              <span>{part}</span>
            </span>
          ))}
        </p>
      </div>

      {headline && headlinePerson ? (
        // «Dirigida por X»: the spark half still opens «Por qué», the name opens
        // X's filmography in Buscar. Two siblings, so no link inside a button.
        <span className="tonight-reason tonight-reason-split">
          <button
            type="button"
            onClick={() => sala?.onWhy(title)}
            aria-label={`Por qué te proponemos ${title.name}: ${headline.text}`}
            className={cn("press-scale inline-flex shrink-0 items-center gap-1.5", focusRing)}
          >
            <SparkIcon />
            <span aria-hidden="true">{title.kind === "SERIES" ? "Creada" : "Dirigida"} por</span>
          </button>
          <Link
            href={buildPersonSearchHref({
              personId: headlinePerson.id,
              role: "director",
              name: headlinePerson.name,
            })}
            aria-label={`Ver la filmografía de ${headlinePerson.name}`}
            className={cn("tonight-reason-person press-scale truncate", personLinkClass)}
          >
            {headlinePerson.name}
          </Link>
        </span>
      ) : headline ? (
        <button
          type="button"
          onClick={() => sala?.onWhy(title)}
          aria-label={`Por qué te proponemos ${title.name}: ${headline.text}`}
          className={cn("tonight-reason press-scale", focusRing)}
        >
          <SparkIcon />
          <span className="truncate">{headline.text}</span>
        </button>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        {title.imdbRating != null ? (
          <span className="tonight-chip" title={`IMDb ${title.imdbRating.toFixed(1)}/10`}>
            <span className="tonight-chip-imdb">IMDb</span>
            <span className="font-semibold text-imdb">{title.imdbRating.toFixed(1)}</span>
          </span>
        ) : null}
        {platformLabel ? (
          <span className="tonight-chip">
            {platform ? (
              <PlatformLogo platform={platform} size={16} className="rounded-[4px]" />
            ) : null}
            {platformLabel}
          </span>
        ) : null}
        {runtime ? (
          <span className={cn("tonight-chip", overflow && "is-over")}>
            <ClockIcon />
            {runtime}
            {nightLine?.state === "over-long" ? (
              <span className="text-[#f0b35a]"> · {nightLine.overflowLabel}</span>
            ) : null}
          </span>
        ) : null}
      </div>
      {nightLine ? <TonightNightLine line={nightLine} /> : null}
      {/* By day the night line is not drawn: «Termina 17:20» takes its slot (FIL-I46-2). */}
      {endsAt && (!nightLine || nightLine.state === "none") ? (
        <p data-ends-at className="tonight-ends-at">
          {endsAt}
        </p>
      ) : null}
      {second ? (
        <Link
          href={`/titulos/${second.id}`}
          data-double-feature
          aria-label={`Sesión doble: después, ${second.name}${second.runtimeMinutes ? ` (${formatRuntimeShort(second.runtimeMinutes)})` : ""}`}
          className={cn("tonight-double press-scale", focusRing)}
        >
          <span aria-hidden="true" className="text-accent">+</span>
          <span className="shrink-0">Sesión doble</span>
          <span aria-hidden="true" className="text-paper/70">·</span>
          <span className="truncate font-medium text-paper">{second.name}</span>
        </Link>
      ) : null}
    </div>
  );
};

const SparkIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true" className="shrink-0 text-accent-hover">
    <path d="M12 2.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z" />
    <path d="M5 15.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3Z" />
  </svg>
);

const ClockIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true" className="text-fog">
    <circle cx="12" cy="12" r="8.5" />
    <path strokeLinecap="round" d="M12 7.5V12l3 2" />
  </svg>
);
