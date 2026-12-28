"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";
import { useJuntosView } from "./JuntosView";

/**
 * A person in «Ven hoy» (UX-18): a real toggle button, so a screen reader says whether they are
 * included. The URL still carries who watches (replace, no scroll), as the link did.
 */
export const WatchingToggle = ({ personId, label, children }: { personId: string; label: string; children: ReactNode }) => {
  const { state, toggle } = useJuntosView();
  const on = state.watching.includes(personId);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}, ${on ? "incluida" : "no incluida"}`}
      onClick={() => toggle(personId)}
      className={cn("vidrio press-scale inline-flex min-h-11 items-center gap-2 pl-2 pr-4 text-sm font-semibold", on && "vidrio-elegido", focusRing)}
    >
      <span className={cn("inline-flex", !on && "opacity-60")}>{children}</span>
      {label}
    </button>
  );
};
