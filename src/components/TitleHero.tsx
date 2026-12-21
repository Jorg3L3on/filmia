import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { CriticsPill } from "@/components/CriticsPill";
import { OriginalTitle } from "@/components/OriginalTitle";
import { PosterImage } from "@/components/PosterImage";
import { SharedPoster } from "@/components/SharedPoster";
import { LaurelIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import { formatStarScore } from "@/lib/labels";
import { isRemoteImage } from "@/lib/tmdb";
import { posterFrame } from "@/lib/ui";

type TitleHeroProps = {
  titleId: string;
  name: string;
  originalName?: string | null;
  posterPath?: string | null;
  backdropSrc?: string | null;
  /** Blurred poster behind the centred poster when the film has no backdrop photo. */
  blurSrc?: string | null;
  year?: number | null;
  runtimeLabel?: string | null;
  kindLabel: string;
  genreLabel?: string | null;
  imdbRating?: number | null;
  /** IMDb title page (FIL-I15-3): the rating chip links there when the id is known. */
  imdbHref?: string | null;
  /** The ficha preview is still resolving OMDb: placeholder chips instead of «sin calificación». */
  imdbPending?: boolean;
  /** Rotten Tomatoes / Metascore 0–100 (FIL-I36): segments of the critics pill. */
  rtScore?: number | null;
  metascore?: number | null;
  awardLabel?: string | null;
  rating?: number | null;
  /** «Te gustó» / «No tanto» from ¿Las viste?, when there are no stars of the person's own. */
  reaction?: string | null;
  watched: boolean;
  /** Catalog.posterAmbient («r g b»): the poster's light on the backdrop. */
  posterAmbient?: string | null;
  /** «Para ti» (FIL-I9): streamed chip next to the IMDb one (unwatched films only). */
  affinity?: ReactNode;
  /** «▶ Tráiler» (FIL-I15): streamed, first chip under the title; nothing when TMDB has none. */
  trailer?: ReactNode;
  /** «● En cines · Horarios ›» / «Llega el jue 22 oct» (FIL-I23-3): streamed, right after the trailer. */
  cinema?: ReactNode;
  /** «Saga Alien · parte 2 de 5» (FIL-I77): streamed, under the ratings; nothing without a saga. */
  saga?: ReactNode;
};

const ambientStyle = (posterAmbient: string | null | undefined) =>
  posterAmbient && /^\d{1,3} \d{1,3} \d{1,3}$/.test(posterAmbient)
    ? ({ "--ficha-glow": posterAmbient } as CSSProperties)
    : undefined;

/**
 * Ficha hero, dirección A «Cartel» (FIL-I4-1): full-bleed backdrop with the
 * poster's light, the poster centred (it is the `poster-{id}` morph target),
 * serif title and the cartelera's chips. Grid items of `.ficha-head`: on
 * desktop the poster sits left and the text right.
 */
export const TitleHero = ({
  titleId,
  name,
  originalName,
  posterPath,
  backdropSrc,
  blurSrc,
  year,
  runtimeLabel,
  kindLabel,
  genreLabel,
  imdbRating,
  imdbHref,
  imdbPending = false,
  rtScore = null,
  metascore = null,
  awardLabel,
  rating,
  reaction = null,
  watched,
  posterAmbient,
  affinity,
  trailer,
  cinema,
  saga,
}: TitleHeroProps) => {
  const restBits = [runtimeLabel, kindLabel, genreLabel].filter(Boolean);
  const photoSrc = backdropSrc ?? blurSrc ?? null;
  const hasScores = imdbRating != null || rtScore != null || metascore != null;

  return (
    <>
      <div className={backdropSrc ? "ficha-backdrop-a is-photo" : "ficha-backdrop-a"} aria-hidden="true">
        {photoSrc ? (
          <Image
            src={photoSrc}
            alt=""
            fill
            sizes="100vw"
            className="ficha-backdrop-a-img object-cover object-[center_25%]"
            // The backdrop is the ficha's LCP: never lazy.
            loading="eager"
            fetchPriority={backdropSrc ? "high" : "low"}
            unoptimized={isRemoteImage(photoSrc)}
          />
        ) : null}
        <div className="ficha-backdrop-a-shade" />
        {/* Secuencia de créditos (FIL-I46-2): a short curtain parts over the backdrop once. */}
        <div className="ficha-curtain">
          <span className="ficha-curtain-panel is-left" />
          <span className="ficha-curtain-panel is-right" />
        </div>
      </div>

      {backdropSrc ? null : (
        <div className="ficha-poster-a" style={ambientStyle(posterAmbient)}>
          <SharedPoster titleId={titleId} className="block w-[42vw] max-w-[168px] sm:w-[280px] sm:max-w-none">
            <PosterImage
              name={name}
              posterPath={posterPath}
              className={`${posterFrame} shadow-[0_28px_64px_rgba(0,0,0,0.72)] ring-1 ring-white/10`}
              priority
              fetchPriority="high"
              sizes="(max-width: 640px) 42vw, 280px"
              tmdbSize="w500"
            />
          </SharedPoster>
        </div>
      )}

      <header className="ficha-info-a">
        <p className="ficha-enter text-[13px] text-fog" style={{ "--i": 1 } as CSSProperties}>
          {year ? <span className="font-semibold text-accent">{year}</span> : null}
          {year && restBits.length > 0 ? " · " : null}
          {restBits.join(" · ")}
        </p>
        <h1
          className="ficha-title-wipe font-serif text-[2.625rem] leading-[1.05] tracking-[-0.02em] text-paper sm:text-7xl sm:leading-[0.98]"
          style={{ "--i": 2 } as CSSProperties}
        >
          {name}
        </h1>
        <OriginalTitle
          name={name}
          originalName={originalName}
          labeled
          className="ficha-enter text-[13px] text-fog"
          style={{ "--i": 3 } as CSSProperties}
        />
        <div
          className="ficha-enter ficha-chips-cascade flex flex-wrap items-center justify-center gap-2 pt-1.5 sm:justify-start"
          style={{ "--i": 3 } as CSSProperties}
        >
          {trailer}
          {cinema}
          {hasScores ? (
            <CriticsPill name={name} imdbRating={imdbRating} imdbHref={imdbHref} rtScore={rtScore} metascore={metascore} />
          ) : imdbPending ? (
            <>
              <span className="shimmer inline-block h-7 w-[4.75rem] rounded-full" aria-hidden="true" />
              <span className="shimmer inline-block h-7 w-32 rounded-full" aria-hidden="true" />
            </>
          ) : null}
          {affinity}
          {!hasScores && !imdbPending ? (
            imdbHref ? (
              // We have no score, but IMDb has the page: open it there (FIL-61).
              <a
                href={imdbHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ver la calificación de ${name} en IMDb`}
                className="inline-flex h-7 items-center gap-1 px-1 text-[11px] leading-none text-mist underline decoration-mist/40 underline-offset-2 transition-colors hover:text-paper"
              >
                Ver calificación en IMDb
                <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className="text-[11px] leading-none text-mist">Aún sin calificación en IMDb</span>
            )
          ) : null}
          {awardLabel ? (
            <span className="inline-flex h-7 max-w-full items-center gap-1 truncate rounded-full border border-star/35 bg-star/10 px-2.5 text-xs font-medium text-star">
              <LaurelIcon />
              <span className="truncate">{awardLabel}</span>
            </span>
          ) : null}
          {rating != null || reaction || watched ? (
            // Yours on a line of its own on the phone (FIL-I36, option B); one row again from sm.
            <div className="flex basis-full flex-wrap items-center justify-center gap-2 sm:contents">
              {rating != null ? (
                <span className="liquid-glass liquid-glass-pill relative inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-star">
                  <StarGlyph />
                  {formatStarScore(rating)}
                  <span className="font-normal text-fog">· Tu calificación</span>
                </span>
              ) : reaction ? (
                <span className="liquid-glass liquid-glass-pill relative inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold text-paper/90">
                  {reaction}
                </span>
              ) : null}
              {watched ? (
                <span
                  className={cn(
                    "inline-flex h-7 items-center rounded-full border border-success/40 bg-success-well px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-success",
                  )}
                >
                  Visto
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {saga}
      </header>
    </>
  );
};

const StarGlyph = () => (
  <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
    <path d="m12 4.5 2.1 4.4 4.8.6-3.5 3.3.9 4.8L12 15.4 7.7 17.6l.9-4.8-3.5-3.3 4.8-.6Z" />
  </svg>
);
