"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { SagaDecadeJump } from "@/lib/saga/progress-core";
import { focusRing } from "@/lib/ui";

/**
 * The scrolling part of La saga's timeline (FIL-IDEA39, step 4): opens
 * centred on your part, and past eight parts carries a row of decade jumps
 * that follow the scroll. Moves the rail only, never the page; smooth unless
 * the person asked for reduced motion. Without JS it is a plain scrolling row.
 */
export type SagaTimelineRailProps = {
  ariaLabel: string;
  currentIndex: number;
  jumps: SagaDecadeJump[];
  children: ReactNode;
};

const itemAt = (rail: HTMLElement, index: number) =>
  rail.querySelectorAll<HTMLElement>("[data-saga-part]")[index] ?? null;

const centreOn = (rail: HTMLElement, item: HTMLElement, behavior: ScrollBehavior) => {
  const left = item.offsetLeft - (rail.clientWidth - item.offsetWidth) / 2;
  rail.scrollTo({ left: Math.max(0, left), behavior });
};

const startOn = (rail: HTMLElement, item: HTMLElement, behavior: ScrollBehavior) => {
  const padding = parseFloat(getComputedStyle(rail).paddingLeft) || 0;
  rail.scrollTo({ left: Math.max(0, item.offsetLeft - padding), behavior });
};

const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function SagaTimelineRail({ ariaLabel, currentIndex, jumps, children }: SagaTimelineRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const currentDecade = () => {
    let active = jumps[0]?.decade ?? null;
    for (const jump of jumps) {
      if (jump.index <= currentIndex) active = jump.decade;
    }
    return active;
  };
  const [activeDecade, setActiveDecade] = useState<number | null>(currentDecade);

  useEffect(() => {
    const rail = railRef.current;
    const item = rail ? itemAt(rail, currentIndex) : null;
    if (rail && item) {
      centreOn(rail, item, "auto");
    }
  }, [currentIndex]);

  const onScroll = useCallback(() => {
    const rail = railRef.current;
    if (!rail || jumps.length === 0) return;
    const items = rail.querySelectorAll<HTMLElement>("[data-saga-part]");
    const edge = rail.scrollLeft + rail.clientWidth / 3;
    let seen = 0;
    items.forEach((item, index) => {
      if (item.offsetLeft <= edge) seen = index;
    });
    let active = jumps[0].decade;
    for (const jump of jumps) {
      if (jump.index <= seen) active = jump.decade;
    }
    setActiveDecade(active);
  }, [jumps]);

  const jumpTo = (jump: SagaDecadeJump) => {
    const rail = railRef.current;
    const item = rail ? itemAt(rail, jump.index) : null;
    if (rail && item) {
      startOn(rail, item, prefersReduced() ? "auto" : "smooth");
      setActiveDecade(jump.decade);
    }
  };

  return (
    <div className="space-y-3">
      {jumps.length > 0 ? (
        <div className="rail -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label="Saltar a una década" data-saga-decades>
          {jumps.map((jump) => {
            const active = jump.decade === activeDecade;
            return (
              <button
                key={jump.decade}
                type="button"
                onClick={() => jumpTo(jump)}
                aria-pressed={active}
                className={cn(
                  "h-8 shrink-0 rounded-full px-3 text-xs font-semibold tabular-nums transition-colors motion-reduce:transition-none",
                  active ? "bg-paper text-ink" : "bg-white/[0.06] text-fog ring-1 ring-inset ring-white/10 hover:text-paper",
                  focusRing,
                )}
              >
                {jump.label}
              </button>
            );
          })}
        </div>
      ) : null}
      <div
        ref={railRef}
        role="list"
        aria-label={ariaLabel}
        onScroll={jumps.length > 0 ? onScroll : undefined}
        className="rail -mx-4 flex snap-x snap-proximity gap-4 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-1 touch-pan-x"
        data-saga-rail
      >
        {children}
      </div>
    </div>
  );
}
