"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

const REVIEW_CLAMP_CHARS = 240;

/** Your review on the ficha (FIL-I41-17): four lines, «Más» opens the rest; a long link wraps. */
export const ReviewText = ({ text }: { text: string }) => {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > REVIEW_CLAMP_CHARS || text.split("\n").length > 4;
  return (
    <div>
      <blockquote
        aria-label="Tu reseña"
        className={cn(
          "whitespace-pre-line text-pretty text-[15px] leading-relaxed text-paper/90 [overflow-wrap:anywhere]",
          long && !expanded && "line-clamp-4",
        )}
      >
        {text}
      </blockquote>
      {long ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className={cn("inline-flex min-h-11 items-center text-sm font-semibold text-paper", focusRing)}
        >
          {expanded ? "Menos" : "Más"}
        </button>
      ) : null}
    </div>
  );
};
