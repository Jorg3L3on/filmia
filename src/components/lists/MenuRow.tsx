import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** One row for every «···» menu of Listas (FIL-146): a glass disc with a white icon, then the words. */
export const menuRowClass = cn(
  "press-scale flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-base font-medium text-paper transition-colors hover:bg-white/[0.07] disabled:opacity-60",
  focusRing,
);

export const MenuDisc = ({ children, danger = false }: { children: ReactNode; danger?: boolean }) => (
  <span className={cn("vidrio inline-flex size-10 shrink-0 items-center justify-center", danger && "vidrio-peligro")}>{children}</span>
);

export const MenuRowText = ({ title, hint }: { title: string; hint?: string }) => (
  <span className="min-w-0 flex-1">
    {title}
    {hint ? <span className="block text-sm font-normal text-fog">{hint}</span> : null}
  </span>
);
