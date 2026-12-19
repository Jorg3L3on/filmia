import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * FIL-90 · the round actions on a Filmia list («Volver a Listas», «Seguir», «Todas a Quiero ver»,
 * «En mis plataformas»): one height, an icon first, a soft glass fill; `on` when it is active.
 */
export const fichaPillClass = ({ on = false, pending = false, className }: { on?: boolean; pending?: boolean; className?: string } = {}) =>
  cn(
    "press-scale inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border pl-3 pr-3.5 text-[13px] font-semibold whitespace-nowrap backdrop-blur transition-colors duration-[var(--duration-hover)] disabled:cursor-not-allowed disabled:opacity-50",
    focusRing,
    on ? "border-accent/55 bg-accent/15 text-accent hover:bg-accent/20" : "border-white/[0.12] bg-white/[0.05] text-paper hover:border-white/25 hover:bg-white/[0.09]",
    pending && "cursor-wait opacity-60",
    className,
  );
