import { cn } from "@/lib/cn";
import { formatStarScore } from "@/lib/labels";

/** A person's rating on the ficha: one gold star and the score out of 5 («4.0»), the same everywhere (FIL-145). */
export const StarScore = ({ rating, className }: { rating: number; className?: string }) => (
  <span
    role="img"
    aria-label={`${formatStarScore(rating)} de 5 estrellas`}
    className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", className)}
  >
    <svg viewBox="0 0 24 24" className="size-[1.05em] shrink-0 text-star" fill="currentColor" aria-hidden="true">
      <path d="m12 4.5 2.1 4.4 4.8.6-3.5 3.3.9 4.8L12 15.4 7.7 17.6l.9-4.8-3.5-3.3 4.8-.6Z" />
    </svg>
    {formatStarScore(rating)}
  </span>
);
