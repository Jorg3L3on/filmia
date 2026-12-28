"use client";

import { useId } from "react";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import { PLATFORM_LABEL, PLATFORMS } from "@/lib/labels";
import { eyebrowClass, focusRing } from "@/lib/ui";

const chipClass = (active: boolean) =>
  cn(
    "vidrio vidrio-toque press-scale min-h-9 px-3.5 text-sm font-medium transition-[transform,background-color,color] duration-[var(--duration-hover)] ease-[var(--ease-out)]",
    focusRing,
    active && "vidrio-elegido",
  );

type PlatformChipsProps = {
  value: Platform | "";
  onChange: (next: Platform | "") => void;
  /** Rendered as a hidden input when the chips live inside a real `<form>`. */
  name?: string;
  hint?: string;
  className?: string;
};

/** «Dónde la vi»: single-select chips, `""` = Ninguna. */
export const PlatformChips = ({
  value,
  onChange,
  name,
  hint,
  className,
}: PlatformChipsProps) => {
  const hintId = useId();

  return (
    <div className={cn("space-y-2", className)}>
      <div className="space-y-0.5">
        <p className={eyebrowClass}>
          Dónde la vi
        </p>
        {hint ? (
          <p id={hintId} className="text-sm text-mist">
            {hint}
          </p>
        ) : null}
      </div>
      <div
        role="group"
        aria-label="Dónde la vi"
        aria-describedby={hint ? hintId : undefined}
        className="group flex flex-wrap gap-2"
      >
        <button
          type="button"
          aria-pressed={value === ""}
          onClick={() => onChange("")}
          className={chipClass(value === "")}
        >
          Ninguna
        </button>
        {PLATFORMS.map((item) => {
          const isCurrent = value === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => onChange(item)}
              className={chipClass(isCurrent)}
            >
              {PLATFORM_LABEL[item]}
            </button>
          );
        })}
      </div>
      {name ? <input type="hidden" name={name} value={value} /> : null}
    </div>
  );
};
