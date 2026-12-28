import { ClockIcon, EyeIcon } from "@/components/watchlist/icons";
import type { SwipeSide } from "@/components/watchlist/useSwipeActions";
import { cn } from "@/lib/cn";

type WatchlistSwipeLayerProps = {
  offset: number;
  armed: SwipeSide | null;
};

/** Short words: the row opens 96 px at most (`SWIPE_MAX_PX`). What shows under a ficha while it slides: «Vi esto» on the right, «Ahora no» on the left. */
export const WatchlistSwipeLayer = ({ offset, armed }: WatchlistSwipeLayerProps) => (
  <>
    <div
      aria-hidden="true"
      className={cn("ficha-swipe-under is-right", armed === "right" && "is-armed", offset <= 0 && "invisible")}
    >
      <span className="ficha-swipe-label">
        <EyeIcon size={20} />
        Vi esto
      </span>
    </div>
    <div
      aria-hidden="true"
      className={cn("ficha-swipe-under is-left", armed === "left" && "is-armed", offset >= 0 && "invisible")}
    >
      <span className="ficha-swipe-label">
        <ClockIcon size={20} />
        Ahora no
      </span>
    </div>
  </>
);
