import { ClockIcon, SparkIcon } from "@/components/watchlist/icons";
import { cn } from "@/lib/cn";
import type { WatchlistHook } from "@/lib/watchlist-hook";

type WatchlistHookLineProps = {
  hook: WatchlistHook | null;
  className?: string;
};

/** The one-line «gancho»: light text for reasons, italic serif for the user's note, muted when snoozed. */
export const WatchlistHookLine = ({ hook, className }: WatchlistHookLineProps) => {
  if (!hook) {
    return null;
  }

  if (hook.kind === "note") {
    return (
      <span className={cn("block truncate font-serif text-[0.9375rem] italic text-paper @max-[11rem]:whitespace-normal", className)}>
        «{hook.text}»
      </span>
    );
  }

  const muted = hook.kind === "snoozed";
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 text-sm",
        muted ? "text-fog" : "text-paper",
        className,
      )}
      title={hook.detail}
    >
      <span className="shrink-0">{muted ? <ClockIcon /> : <SparkIcon />}</span>
      <span className="truncate @max-[11rem]:whitespace-normal">{hook.text}</span>
    </span>
  );
};
