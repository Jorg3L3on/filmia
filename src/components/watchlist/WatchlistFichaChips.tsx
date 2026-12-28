import { ImdbBadge } from "@/components/ImdbBadge";
import { PlatformLogo } from "@/components/PlatformLogo";
import { LaurelIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import type { WatchlistFichaPlatform } from "@/lib/watchlist-ficha";

type WatchlistFichaChipsProps = {
  imdbRating: number | null;
  platform: WatchlistFichaPlatform | null;
  awardLabel: string | null;
  className?: string;
};

/** IMDb · platform (+N) · awards, as words and not capsules: they are not buttons. Spans only: it also lives inside the row's button. */
export const WatchlistFichaChips = ({
  imdbRating,
  platform,
  awardLabel,
  className,
}: WatchlistFichaChipsProps) => {
  if (imdbRating == null && !platform && !awardLabel) {
    return null;
  }

  return (
    <span className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-paper", className)}>
      <ImdbBadge rating={imdbRating} compact />
      {platform ? (
        <span className="inline-flex items-center gap-1.5">
          {platform.platform ? <PlatformLogo platform={platform.platform} size={16} className="rounded-full" /> : null}
          {platform.label}
          {platform.extraCount > 0 ? <span className="text-fog">+{platform.extraCount}</span> : null}
        </span>
      ) : null}
      {awardLabel ? (
        <span className="inline-flex max-w-full items-center gap-1">
          <LaurelIcon />
          <span className="truncate">{awardLabel}</span>
        </span>
      ) : null}
    </span>
  );
};
