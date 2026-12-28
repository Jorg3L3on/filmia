import type { SeriesStatus } from "@/db";
import { cn } from "@/lib/cn";
import { SERIES_STATUS_CLASS, SERIES_STATUS_LABEL } from "@/lib/labels";

type SeriesStatusBadgeProps = {
  status: SeriesStatus | null | undefined;
  compact?: boolean;
  className?: string;
};

export const SeriesStatusBadge = ({
  status,
  compact = false,
  className,
}: SeriesStatusBadgeProps) => {
  if (!status) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-semibold",
        compact ? "h-6 px-2 text-sm" : "h-7 px-2.5 text-sm",
        SERIES_STATUS_CLASS[status],
        className,
      )}
    >
      {SERIES_STATUS_LABEL[status]}
    </span>
  );
};
