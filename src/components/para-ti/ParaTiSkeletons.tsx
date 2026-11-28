import { PosterRailSkeleton } from "@/components/PageSkeletons";

const Bar = ({ className }: { className: string }) => <span className={`shimmer block rounded-lg ${className}`} aria-hidden="true" />;

/** The three ready shelves while they load: same blocks as `ParaTiShelfRow` (FIL-I60-4). */
export const ShelvesSkeleton = () => (
  <div className="para-ti-shelves" aria-busy="true" aria-label="Cargando estantes">
    {[0, 1, 2].map((index) => (
      <div key={index} className="para-ti-shelf-row">
        <div className="mb-3 flex items-baseline justify-between">
          <Bar className="h-7 w-52 sm:h-8" />
          <Bar className="h-3 w-5" />
        </div>
        <PosterRailSkeleton count={4} itemClassName="w-[7.5rem] sm:w-36" />
        <div className="h-[3.25rem]" aria-hidden="true" />
      </div>
    ))}
  </div>
);

/** An antojo's shelf while it loads: the shelf's height and the card under it. */
export const ShelfSkeleton = () => (
  <div className="para-ti-shelf" aria-busy="true" aria-label="Cargando títulos">
    <div className="para-ti-track-skeleton">
      <span className="shimmer block h-full w-[var(--depth)] rounded-poster" aria-hidden="true" />
    </div>
    <div className="para-ti-center-row">
      <Bar className="float-right ml-3 h-11 w-36 rounded-full" />
      <Bar className="h-7 w-1/2" />
      <Bar className="mt-2 h-4 w-1/3" />
      <Bar className="mt-6 h-11 w-64 rounded-full" />
    </div>
  </div>
);

/** The count line and the filter bar while they load (FIL-I61-1): same heights, no shift. */
export const ControlsSkeleton = () => (
  <div aria-hidden="true">
    <div className="para-ti-count">
      <Bar className="h-4 w-48" />
    </div>
    <div className="para-ti-bar">
      <Bar className="h-11 w-28 rounded-full" />
      <Bar className="h-11 w-32 rounded-full" />
    </div>
  </div>
);

/** The grid while it loads (FIL-I61-2): same columns and poster ratio as `AntojoGridView`. */
export const GridSkeleton = () => (
  <div className="para-ti-grid-wrap" aria-busy="true" aria-label="Cargando títulos">
    <div className="para-ti-grid">
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index}>
          <span className="shimmer block aspect-[2/3] w-full rounded-poster" aria-hidden="true" />
          <Bar className="mt-2 h-3.5 w-4/5" />
          <Bar className="mt-1.5 h-2.5 w-1/2" />
        </div>
      ))}
    </div>
  </div>
);
