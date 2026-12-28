import type { CSSProperties } from "react";

/** Inline vars for `.stagger-in`. No client directive — Server Components call it. */
export const staggerStyle = (index: number, stepMs = 50): CSSProperties =>
  ({
    "--stagger": index,
    "--stagger-step": `${stepMs}ms`,
  }) as CSSProperties;

/** How far the dock pill stretches for a jump of `distance` tabs (one tab 1.35×, capped at 1.9×). */
export const dockStretchScale = (distance: number) =>
  distance <= 0 ? 1 : Math.min(1.9, 1 + 0.35 * distance);
