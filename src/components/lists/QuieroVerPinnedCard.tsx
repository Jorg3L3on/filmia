import Link from "next/link";
import type { PosterStackItem } from "@/components/PosterStack";
import { collectionCountLabel } from "@/lib/labels";
import { PosterImage } from "@/components/PosterImage";
import { ChevronIcon } from "@/components/profile/ProfileRows";
import { cn } from "@/lib/cn";
import { focusRing, glassRowClass } from "@/lib/ui";

/**
 * Quiero ver pinned at the top of Listas (FIL-34, option A): Listas took its tab, so the
 * queue opens from here. Title, count, up to four posters fanned to the right, chevron.
 * The name is always whole: with large text or a narrow phone the last posters give way (05-18).
 */
export const QuieroVerPinnedCard = ({
  name,
  itemCount,
  seriesCount,
  posters,
}: {
  name: string;
  itemCount: number;
  seriesCount?: number;
  posters: PosterStackItem[];
}) => {
  const countLabel = collectionCountLabel(itemCount, seriesCount);
  const shown = posters.slice(0, 4);

  return (
    <Link
      href="/watchlist"
      aria-label={`${name}: ${countLabel}`}
      className={cn(
        glassRowClass,
        "profile-row-press flex min-h-28 items-center gap-3 py-4 pr-3.5 pl-5 hover:bg-white/[0.06] active:bg-white/[0.08]",
        focusRing,
      )}
    >
      <span className="min-w-fit flex-1">
        <span className="block whitespace-nowrap font-serif text-[1.375rem] leading-tight text-paper">{name}</span>
        <span className="mt-1 block text-sm tabular-nums text-fog">{countLabel}</span>
      </span>
      {shown.length > 0 ? (
        <span className="flex h-[72px] min-w-0 flex-row flex-wrap justify-end overflow-hidden -space-x-6" aria-hidden="true">
          {shown.map((title, index) => (
            <span
              key={title.id}
              className="relative h-[72px] w-12 shrink-0 overflow-hidden rounded-lg border border-canvas bg-well shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
              style={{ zIndex: shown.length - index }}
            >
              <PosterImage name={title.name} posterPath={title.posterPath} sizes="48px" className="h-full rounded-none" ratio="fill" />
            </span>
          ))}
        </span>
      ) : null}
      <ChevronIcon className="size-5 shrink-0 text-fog" />
    </Link>
  );
};
