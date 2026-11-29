"use client";

import { useEffect, useRef } from "react";
import type { DismissWhy } from "@/app/actions/para-ti";
import { cn } from "@/lib/cn";
import type { ParaTiTitle } from "@/lib/para-ti/rank";
import { focusRing } from "@/lib/ui";

/**
 * After «No me interesa» (FIL-I64-6): one row of chips in place of the actions, same height. Each
 * says what it does; choosing nothing for a few seconds (or scrolling on) is plain «No me interesa».
 */
export const WhyChips = ({ title, onChoose }: { title: ParaTiTitle; onChoose: (choice: DismissWhy) => void }) => {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);
  const chips: Array<{ choice: DismissWhy; label: string }> = [
    { choice: "seen", label: "Ya la vi" },
    ...(title.neverChip ? [{ choice: "never" as const, label: title.neverChip.label }] : []),
    { choice: "type", label: "No este tipo" },
    { choice: "today", label: "Hoy no" },
  ];
  return (
    <div className="para-ti-actions para-ti-why" role="group" aria-label={`¿Por qué no te interesa ${title.name}?`}>
      <span className="para-ti-why-q" aria-hidden="true">
        ¿Por qué?
      </span>
      {chips.map((chip, index) => (
        <button
          key={chip.choice}
          ref={index === 0 ? first : undefined}
          type="button"
          onClick={() => onChoose(chip.choice)}
          className={cn("para-ti-option para-ti-why-chip", focusRing)}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
};
