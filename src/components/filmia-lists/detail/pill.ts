import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * FIL-90 · the round actions on a Filmia list («Seguir», «Todas a Quiero ver», the filters): one
 * height, the shared glass; `on` turns white (FIL-146).
 */
export const fichaPillClass = ({ on = false, pending = false, className }: { on?: boolean; pending?: boolean; className?: string } = {}) =>
  cn(
    "vidrio press-scale inline-flex h-11 shrink-0 items-center justify-center gap-1.5 px-4 text-sm font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
    focusRing,
    on && "vidrio-elegido",
    pending && "cursor-wait opacity-60",
    className,
  );
