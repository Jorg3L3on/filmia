"use client";

import type { ReactNode } from "react";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { staggerStyle } from "@/lib/motion-style";
import { focusRing } from "@/lib/ui";

export type PosterTileState = "none" | "seen" | "favorite" | "selected";

type PosterPickTileProps = {
  name: string;
  posterPath: string | null;
  year?: number | null;
  state: PosterTileState;
  onClick: () => void;
  ariaLabel: string;
  index?: number;
  /** Corner badge: IMDb score, platform logo… */
  badge?: ReactNode;
  caption?: string | null;
  /** The last tap is still being saved. */
  saving?: boolean;
  disabled?: boolean;
  priority?: boolean;
  className?: string;
};

/** Poster button for the Bienvenida grids: white glass check when seen or queued, star when favourite. */
export const PosterPickTile = ({
  name,
  posterPath,
  year,
  state,
  onClick,
  ariaLabel,
  index = 0,
  badge,
  caption,
  saving = false,
  disabled = false,
  priority = false,
  className,
}: PosterPickTileProps) => (
  <li className={cn("stagger-in min-w-0", className)} style={staggerStyle(index, 40)}>
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={state === "selected" || state === "favorite" || state === "seen"}
      data-state={state}
      className={cn(
        "year-tile press-scale group relative block w-full overflow-hidden rounded-poster bg-well text-left shadow-[0_10px_24px_rgba(0,0,0,0.45)]",
        "transition-[box-shadow,transform] duration-[var(--duration-hover)] ease-[var(--ease-out)]",
        state === "favorite" && "is-favorite",
        state === "seen" && "is-seen",
        state === "selected" && "is-selected",
        (saving || disabled) && "is-pending",
        focusRing,
      )}
    >
      <PosterImage name={name} posterPath={posterPath} priority={priority} sizes="(max-width: 640px) 33vw, 160px" />
      <span className="year-tile-scrim" aria-hidden="true" />
      {state === "favorite" ? (
        <span className="year-crown" aria-hidden="true">
          <StarIcon />
        </span>
      ) : null}
      {state === "selected" || state === "seen" ? (
        <span className="year-check" aria-hidden="true">
          <CheckIcon />
        </span>
      ) : null}
      {badge ? <span className="year-tile-badge">{badge}</span> : null}
      <span className="year-tile-caption">
        <span className="block truncate text-sm font-semibold leading-tight text-paper">{name}</span>
        {caption ?? year ? (
          <span className="block truncate text-sm text-paper/80">{caption ?? year}</span>
        ) : null}
      </span>
    </button>
  </li>
);

export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const StarIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
    <path d="m12 3.2 2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.8-5.4 2.8 1-6L3.2 9.6l6.1-.9L12 3.2Z" />
  </svg>
);
