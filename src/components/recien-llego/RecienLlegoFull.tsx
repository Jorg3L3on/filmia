"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Platform, TitleKind } from "@/db/enums";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import {
  RECIEN_LLEGO_WINDOW_DAYS,
  arrivalDayLabel,
  countByPlatform,
  filterArrivals,
  pageDays,
  pageNotice,
  parseRecienLlegoFilters,
  recienLlegoHref,
  type RecentArrival,
} from "@/lib/recien-llego";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";
import styles from "./RecienLlegoDia.module.css";

const KIND_CHOICES: { value: TitleKind | null; label: string }[] = [
  { value: null, label: "Todo" },
  { value: "MOVIE", label: "Películas" },
  { value: "SERIES", label: "Series" },
];

const kindWord = (kind: TitleKind) => (kind === "SERIES" ? "Serie" : "Película");
const kindPlural = (kind: TitleKind) => (kind === "SERIES" ? "series" : "películas");

/** Keeps the filters, the page and the opened days in the address, so going back to the page lands where it was. */
const writeUrl = (platform: Platform | null, kind: TitleKind | null, page: number, days: readonly string[]) => {
  window.history.replaceState(
    null,
    "",
    recienLlegoHref({ platform: platform ?? undefined, kind: kind ?? undefined, page, days: [...days] }),
  );
};

/** The titles on screen; what a closed day hides has no box. */
const titlesShown = (root: HTMLElement | null) =>
  [...(root?.querySelectorAll<HTMLElement>("a[data-recien-llego]") ?? [])].filter((link) => link.offsetParent !== null);

/** A premiere: poster, synopsis, platform and IMDb. */
const Estreno = ({ title, now }: { title: RecentArrival; now: Date }) => (
  <Link
    href={previewFichaHref(title.kind, title.tmdbId)}
    className={cn("rl-hero rlp-hero press-scale", focusRing)}
    data-nav-anchor={title.catalogId}
    data-recien-llego="estreno"
  >
    <div className="rl-hero-poster">
      <PosterImage name={title.name} posterPath={title.posterPath} ratio="fill" sizes="(min-width: 768px) 160px, 128px" />
    </div>
    <div className="rl-hero-text">
      <p className="rl-hero-kicker">
        <span className="rl-badge">Estreno</span>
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

/** One poster of a day. */
const Cartel = ({ title }: { title: RecentArrival }) => (
  <li>
    <Link
      href={previewFichaHref(title.kind, title.tmdbId)}
      className={cn("rlp-card press-scale", focusRing)}
      aria-label={`${title.name}${title.year ? ` (${title.year})` : ""}, ${kindWord(title.kind).toLowerCase()} en ${PLATFORM_SERVICE_LABEL[title.platform]}`}
      data-nav-anchor={title.catalogId}
      data-recien-llego="cartel"
    >
      <div className="rl-card-poster rlp-card-poster">
        <PosterImage
          name={title.name}
          posterPath={title.posterPath}
          ratio="fill"
          sizes="(min-width: 1024px) 160px, (min-width: 640px) 22vw, 30vw"
        />
        <PlatformLogo platform={title.platform} size={22} className="rl-card-logo rounded-[6px]" />
      </div>
      <span className="rl-card-name">{title.name}</span>
      <span className="rlp-card-meta">
        {[kindWord(title.kind), title.year].filter(Boolean).join(" · ")}
        {title.imdbRating != null ? ` · IMDb ${title.imdbRating.toFixed(1)}` : ""}
      </span>
    </Link>
  </li>
);

/**
 * «Recién llegó», complete (FIL-I75-3): everything of the last 14 days on the user's platforms,
 * premieres first and then one section per day, 12 at a time with «Ver más días», with the same
 * platform and kind chips as Hoy, and a clear notice when nothing is left to show.
 */
export const RecienLlegoFull = ({
  arrivals,
  userPlatforms,
  now: nowIso,
}: {
  arrivals: RecentArrival[];
  userPlatforms: Platform[];
  now: string;
}) => {
  const now = new Date(nowIso);
  // From the address on screen, not from the server: Back reuses the page as it was first asked
  // for, before the filters and the days opened on it were written (01-7).
  const searchParams = useSearchParams();
  const [initial] = useState(() => parseRecienLlegoFilters(Object.fromEntries(searchParams)));
  const [platform, setPlatform] = useState<Platform | null>(
    initial.platform && userPlatforms.includes(initial.platform) ? initial.platform : null,
  );
  const [kind, setKind] = useState<TitleKind | null>(initial.kind ?? null);
  const [page, setPage] = useState(initial.page);
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(() => new Set(initial.days));
  const rootRef = useRef<HTMLDivElement>(null);

  const choose = (nextPlatform: Platform | null, nextKind: TitleKind | null) => {
    setPlatform(nextPlatform);
    setKind(nextKind);
    setPage(1);
    setOpenDays(new Set());
    writeUrl(nextPlatform, nextKind, 1, []);
  };
  /** Shows more and leaves the focus on the first title that was not there: its button may be gone. */
  const reveal = (update: () => void) => {
    const before = new Set(titlesShown(rootRef.current));
    flushSync(update);
    titlesShown(rootRef.current).find((link) => !before.has(link))?.focus({ preventScroll: true });
  };
  const more = () => {
    reveal(() => setPage(page + 1));
    writeUrl(platform, kind, page + 1, [...openDays]);
  };

  const filters = { ...(platform ? { platform } : {}), ...(kind ? { kind } : {}) };
  const notice = pageNotice(userPlatforms, arrivals, filters);

  if (notice === "sin-plataformas") {
    return (
      <div className="rlp-notice" data-recien-llego="sin-plataformas">
        <p className="rlp-notice-title font-serif">Aún no eliges tus plataformas</p>
        <p>Dinos qué servicios tienes y aquí verás todo lo que les llegó en los últimos {RECIEN_LLEGO_WINDOW_DAYS} días.</p>
        <Link href="/perfil#plataformas" className={cn("rl-more vidrio vidrio-fuerte rlp-notice-action press-scale", focusRing)}>
          Elegir mis plataformas
        </Link>
      </div>
    );
  }

  if (notice === "vacio") {
    return (
      <div className="rlp-notice" data-recien-llego="vacio">
        <p className="rlp-notice-title font-serif">Nada nuevo por ahora</p>
        <p>En los últimos {RECIEN_LLEGO_WINDOW_DAYS} días no llegó nada a tus plataformas que no hayas visto.</p>
        <Link href="/" className={cn("rl-more vidrio vidrio-fuerte rlp-notice-action press-scale", focusRing)}>
          Volver a Inicio
        </Link>
      </div>
    );
  }

  const matching = filterArrivals(arrivals, filters);
  const counts = new Map(countByPlatform(filterArrivals(arrivals, kind ? { kind } : {}), userPlatforms).map((c) => [c.platform, c.count]));
  const kindTotal = filterArrivals(arrivals, kind ? { kind } : {}).length;
  const { estrenos, days, remaining } = pageDays(matching, page, now, openDays);
  const openDay = (key: string) => {
    const next = new Set([...openDays, key]);
    reveal(() => setOpenDays(next));
    writeUrl(platform, kind, page, [...next]);
  };

  return (
    <div ref={rootRef} className="rlp" data-recien-llego="pagina" data-recien-llego-count={arrivals.length}>
      <div className="act-two-services rlp-chips" role="group" aria-label="Plataforma">
        <button
          type="button"
          aria-pressed={platform === null}
          onClick={() => choose(null, kind)}
          className={cn("act-two-service vidrio rl-all press-scale", platform === null && "vidrio-elegido", focusRing)}
        >
          Todas <span className="rl-count">{kindTotal}</span>
        </button>
        {userPlatforms.map((entry) => (
          <button
            key={entry}
            type="button"
            aria-pressed={entry === platform}
            onClick={() => choose(entry === platform ? null : entry, kind)}
            className={cn("act-two-service vidrio press-scale", entry === platform && "vidrio-elegido", focusRing)}
          >
            <PlatformLogo platform={entry} size={22} className="rounded-[7px]" />
            {PLATFORM_SERVICE_LABEL[entry]} <span className="rl-count">{counts.get(entry) ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="act-two-kinds rlp-chips" role="group" aria-label="Tipo">
        {KIND_CHOICES.map((choice) => (
          <button
            key={choice.label}
            type="button"
            aria-pressed={choice.value === kind}
            onClick={() => choose(platform, choice.value)}
            className={cn("act-two-kind", choice.value === kind && "vidrio vidrio-elegido", focusRing)}
          >
            {choice.label}
          </button>
        ))}
      </div>

      {notice === "filtro-vacio" ? (
        <div className="rlp-notice" data-recien-llego="filtro-vacio" role="status">
          <p className="rlp-notice-title font-serif">Nada con este filtro</p>
          <p>
            No llegaron {kind ? kindPlural(kind) : "títulos"}
            {platform ? ` a ${PLATFORM_SERVICE_LABEL[platform]}` : ""} en los últimos {RECIEN_LLEGO_WINDOW_DAYS} días.
          </p>
          <button type="button" onClick={() => choose(null, null)} className={cn("rl-more vidrio vidrio-fuerte rlp-notice-action press-scale", focusRing)}>
            Quitar filtros
          </button>
        </div>
      ) : (
        <>
          <p className="rlp-summary" aria-live="polite">
            {matching.length} {matching.length === 1 ? "título" : "títulos"}
          </p>
          {estrenos ? (
            <section className="rlp-group" aria-labelledby="rlp-estrenos" data-recien-llego-group="estrenos">
              <h2 id="rlp-estrenos" className="rlp-group-title font-serif">
                Estrenos <span className="rl-count">{estrenos.items.length}</span>
              </h2>
              <div className="rlp-heroes">
                {estrenos.items.map((title) => (
                  <Estreno key={title.catalogId} title={title} now={now} />
                ))}
              </div>
            </section>
          ) : null}
          {days.length > 0 ? (
            <div className="rlp-days">
              {days.map((group) => (
                <section
                  key={group.key}
                  className={cn("rlp-day", styles.day, !group.open && styles.closed)}
                  aria-labelledby={`rlp-${group.key}`}
                  data-recien-llego-group="dia"
                  {...Object.fromEntries(group.overflows.map((columns) => [`data-sobra-${columns}`, ""]))}
                >
                  <h2 id={`rlp-${group.key}`} className="rlp-day-title font-serif">
                    {group.label} <span className="rl-count">{group.total}</span>
                  </h2>
                  <ul className="rlp-grid" id={`rlp-${group.key}-titulos`}>
                    {group.items.map((title) => (
                      <Cartel key={title.catalogId} title={title} />
                    ))}
                  </ul>
                  {!group.open && group.overflows.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => openDay(group.key)}
                      aria-expanded={false}
                      aria-controls={`rlp-${group.key}-titulos`}
                      className={cn("rl-more vidrio press-scale", styles.more, focusRing)}
                      data-recien-llego="dia-completo"
                    >
                      Ver los {group.total} de este día
                    </button>
                  ) : null}
                </section>
              ))}
            </div>
          ) : null}
          {remaining > 0 ? (
            <button type="button" onClick={more} className={cn("rl-more vidrio rlp-more press-scale", focusRing)} data-recien-llego="mas">
              Ver más días
            </button>
          ) : page > 1 ? (
            <p className="rlp-summary rlp-end">Eso es todo lo de estos {RECIEN_LLEGO_WINDOW_DAYS} días.</p>
          ) : null}
        </>
      )}
    </div>
  );
};
