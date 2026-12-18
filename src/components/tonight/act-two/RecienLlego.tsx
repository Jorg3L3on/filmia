"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { Platform, TitleKind } from "@/db/enums";
import { MarqueeBulbs } from "@/components/cine/CineParts";
import { FadeRail } from "@/components/cine/FadeRail";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { useActTwoActions } from "@/components/tonight/act-two/ActTwoActions";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import {
  arrivalDayLabel,
  hoyCartelera,
  RECIEN_LLEGO_WINDOW_DAYS,
  type PlatformCount,
  type RecentArrival,
} from "@/lib/recien-llego";
import { SERVICE_TINT } from "@/lib/service-charts";
import { focusRing } from "@/lib/ui";

const KIND_CHOICES: { value: TitleKind | null; label: string }[] = [
  { value: null, label: "Todo" },
  { value: "MOVIE", label: "Películas" },
  { value: "SERIES", label: "Series" },
];

const kindWord = (kind: TitleKind) => (kind === "SERIES" ? "Serie" : "Película");

const fullPageHref = (platform: Platform | null, kind: TitleKind | null) => {
  const params = new URLSearchParams();
  if (platform) params.set("plataforma", platform);
  if (kind) params.set("tipo", kind);
  const query = params.toString();
  return query ? `/recien-llego?${query}` : "/recien-llego";
};

/** The big one: poster, synopsis, platform and IMDb (FIL-I75-2). */
const Estreno = ({ title, now, twin }: { title: RecentArrival; now: Date; twin?: boolean }) => {
  const { hrefFor } = useActTwoActions();
  return (
    <Link
      href={hrefFor(title)}
      className={cn("rl-hero press-scale", twin && "is-twin", focusRing)}
      style={{ "--svc": SERVICE_TINT[title.platform] } as CSSProperties}
      data-recien-llego="estreno"
    >
      <div className="rl-hero-poster">
        <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="(min-width: 768px) 160px, 128px" />
      </div>
      <div className="rl-hero-text">
        <p className="rl-hero-kicker">
          {title.premiere ? <span className="rl-badge">Estreno</span> : null}
          <span>{arrivalDayLabel(title.availableSince, now)}</span>
        </p>
        <h3 className="rl-hero-name font-serif">{title.name}</h3>
        <p className="rl-hero-meta">
          <PlatformLogo platform={title.platform} size={20} className="rounded-[6px]" />
          <span>{PLATFORM_SERVICE_LABEL[title.platform]}</span>
          <span aria-hidden="true">·</span>
          <span>{[kindWord(title.kind), title.year].filter(Boolean).join(" ")}</span>
          {title.imdbRating != null ? <span className="rl-imdb">IMDb {title.imdbRating.toFixed(1)}</span> : null}
        </p>
        {title.overview ? <p className="rl-hero-overview">{title.overview}</p> : null}
      </div>
    </Link>
  );
};

/** One poster of the reel, with the day it arrived. */
const Cartel = ({ title, now, twin, index }: { title: RecentArrival; now: Date; twin: boolean; index: number }) => {
  const { hrefFor } = useActTwoActions();
  return (
    <div role="listitem" className={cn("rl-reel-item", twin && "is-twin")} style={{ "--i": index } as CSSProperties}>
      <Link
        href={hrefFor(title)}
        className={cn("rl-card press-scale", focusRing)}
        aria-label={`${title.name}${title.year ? ` (${title.year})` : ""}, llegó a ${PLATFORM_SERVICE_LABEL[title.platform]} ${arrivalDayLabel(title.availableSince, now).toLowerCase()}`}
      >
        <div className="rl-card-poster">
          <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="148px" />
          <PlatformLogo platform={title.platform} size={22} className="rl-card-logo rounded-[6px]" />
          {title.premiere ? <span className="rl-badge rl-card-badge">Estreno</span> : null}
        </div>
        <span className="rl-card-day">{arrivalDayLabel(title.availableSince, now)}</span>
        <span className="rl-card-name">{title.name}</span>
      </Link>
    </div>
  );
};

/**
 * «Recién llegó» on Hoy as a billboard (FIL-I75-2): the newest premiere big, a reel of large
 * posters with their arrival day, chips per platform with counts and Todo / Películas / Series.
 * Never more than 12; «Ver las N» opens the full page.
 */
export const RecienLlego = ({
  arrivals,
  platforms,
  now,
  bulbs = true,
}: {
  arrivals: RecentArrival[];
  platforms: PlatformCount[];
  now: Date;
  /** The row of bulbs over the title; Inicio leaves it out (FIL-I85-3). */
  bulbs?: boolean;
}) => {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [kind, setKind] = useState<TitleKind | null>(null);
  if (arrivals.length === 0) {
    return null;
  }
  const userPlatforms = platforms.map((entry) => entry.platform);
  const { shown, total, platforms: chips } = hoyCartelera(
    arrivals,
    { ...(platform ? { platform } : {}), ...(kind ? { kind } : {}) },
    userPlatforms,
  );
  const kindTotal = chips.reduce((sum, chip) => sum + chip.count, 0);
  const kinds = KIND_CHOICES.filter((choice) => !choice.value || arrivals.some((row) => row.kind === choice.value));
  const [first, second] = shown;
  const reel = shown.slice(1);

  return (
    <section className="act-two-block rl" aria-labelledby="act-two-arrivals-title" data-act-two="arrivals">
      {bulbs ? <MarqueeBulbs count={8} className="px-1" /> : null}
      <div className="act-two-head">
        <h2 id="act-two-arrivals-title" className="font-serif">
          Recién <em>llegó</em>
        </h2>
        <p>
          Últimos {RECIEN_LLEGO_WINDOW_DAYS} días en tus plataformas · {arrivals.length}{" "}
          {arrivals.length === 1 ? "título" : "títulos"}
        </p>
      </div>
      {chips.length > 1 || platform ? (
        <div className="act-two-services" role="group" aria-label="Plataforma">
          <button
            type="button"
            aria-pressed={platform === null}
            onClick={() => setPlatform(null)}
            className={cn("act-two-service rl-all press-scale", focusRing)}
            style={{ "--svc": "240 242 244" } as CSSProperties}
          >
            Todas <span className="rl-count">{kindTotal}</span>
          </button>
          {chips.map((chip) => (
            <button
              key={chip.platform}
              type="button"
              aria-pressed={chip.platform === platform}
              onClick={() => setPlatform(chip.platform === platform ? null : chip.platform)}
              className={cn("act-two-service press-scale", focusRing)}
              style={{ "--svc": SERVICE_TINT[chip.platform] } as CSSProperties}
            >
              <PlatformLogo platform={chip.platform} size={22} className="rounded-[7px]" />
              {PLATFORM_SERVICE_LABEL[chip.platform]} <span className="rl-count">{chip.count}</span>
            </button>
          ))}
        </div>
      ) : null}
      {kinds.length > 2 ? (
        <div className="act-two-kinds" role="group" aria-label="Tipo">
          {kinds.map((choice) => (
            <button
              key={choice.label}
              type="button"
              aria-pressed={choice.value === kind}
              onClick={() => setKind(choice.value)}
              className={cn("act-two-kind", focusRing)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      ) : null}
      {first ? (
        <div key={`${platform}-${kind}`} className={cn("rl-heroes act-two-rise", second && "has-twin")}>
          <Estreno title={first} now={now} />
          {second ? <Estreno title={second} now={now} twin /> : null}
        </div>
      ) : (
        <p className="rl-empty">Nada de esto en los últimos {RECIEN_LLEGO_WINDOW_DAYS} días.</p>
      )}
      {reel.length > 0 ? (
        <FadeRail key={`reel-${platform}-${kind}`} label="Recién llegó" className="act-two-rail rl-reel act-two-rise">
          {reel.map((title, index) => (
            <Cartel key={title.catalogId} title={title} now={now} twin={index === 0} index={index} />
          ))}
        </FadeRail>
      ) : null}
      {total > shown.length ? (
        <Link href={fullPageHref(platform, kind)} className={cn("rl-more press-scale", focusRing)}>
          Ver las {total}
        </Link>
      ) : null}
    </section>
  );
};
