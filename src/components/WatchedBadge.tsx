import { cn } from "@/lib/cn";

type WatchedBadgeProps = {
  compact?: boolean;
  className?: string;
};

export const WatchedBadge = ({
  compact = false,
  className,
}: WatchedBadgeProps) => {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-[#f4f6f8] font-semibold text-[#14181d]",
        compact ? "h-6 px-2 text-sm" : "h-7 px-2.5 text-sm",
        className,
      )}
    >
      Visto
    </span>
  );
};
