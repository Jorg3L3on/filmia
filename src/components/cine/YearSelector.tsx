"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCambio } from "@/components/cine/Cambio";
import { yearHref } from "@/components/cine/YearLinks";
import { useRailFade } from "@/components/cine/useRailFade";
import { topYearOptions } from "@/lib/cine-top";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/**
 * Year chips (FIL-I23-1): the active one is centred when the rail mounts or the year changes
 * (no animation) and both edges fade when there is more.
 * `hrefTemplate` keeps the page (Cine or the full top): `{year}` is replaced.
 */
export const YearSelector = ({ year, today, hrefTemplate }: { year: number; today: string; hrefTemplate: string }) => {
  const { shown, onLink } = useCambio(String(year));
  const railRef = useRef<HTMLElement>(null);
  useRailFade(railRef);

  useEffect(() => {
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !active) {
      return;
    }
    rail.scrollLeft = active.offsetLeft + active.offsetWidth / 2 - rail.clientWidth / 2;
  }, [year]);

  return (
    <nav ref={railRef} aria-label="Año" className="rail cine-fade relative -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {topYearOptions(today).map((option) => {
        const chosen = String(option) === shown;
        const href = yearHref(hrefTemplate, option);
        return (
          <Link
            key={option}
            href={href}
            scroll={false}
            onClick={onLink(String(option), href)}
            aria-current={chosen ? "page" : undefined}
            className={cn("vidrio inline-flex h-11 shrink-0 items-center px-4 text-sm font-semibold tabular-nums", chosen && "vidrio-elegido", focusRing)}
          >
            {option}
          </Link>
        );
      })}
    </nav>
  );
};
