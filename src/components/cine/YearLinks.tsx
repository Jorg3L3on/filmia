"use client";

import Link from "next/link";
import { useCambio } from "@/components/cine/Cambio";
import { CineIcon } from "@/components/cine/CineUi";
import { topYearOptions } from "@/lib/cine-top";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** `{year}` in the template: each page keeps its own address (Cine's block or the whole top). */
export const yearHref = (template: string, year: number) => template.replace("{year}", String(year));

/** «‹ 2026 ›»: a year at a time, the ends switched off. */
export const CambioDeAnio = ({ year: loaded, today, hrefTemplate }: { year: number; today: string; hrefTemplate: string }) => {
  const { shown, onLink } = useCambio(String(loaded));
  const year = Number(shown);
  const years = topYearOptions(today);
  const side = (target: number, icon: "left" | "right") => {
    const href = yearHref(hrefTemplate, target);
    return years.includes(target) ? (
      <Link href={href} scroll={false} onClick={onLink(String(target), href)} aria-label={`Ver ${target}`} className={cn("grid size-11 place-items-center rounded-full", focusRing)}>
        <CineIcon name={icon} className="size-[17px]" />
      </Link>
    ) : (
      <span aria-hidden="true" className="grid size-11 place-items-center opacity-35">
        <CineIcon name={icon} className="size-[17px]" />
      </span>
    );
  };
  return (
    <nav aria-label="Año" className="cine-anio">
      {side(year - 1, "left")}
      <span aria-current="page" className="text-sm font-semibold tabular-nums">{year}</span>
      {side(year + 1, "right")}
    </nav>
  );
};

/** «mira 2023 ›» inside a sentence. */
export const OtherYearLink = ({ year, hrefTemplate }: { year: number; hrefTemplate: string }) => {
  const { onLink } = useCambio("");
  const href = yearHref(hrefTemplate, year);
  return (
    <Link href={href} scroll={false} onClick={onLink(String(year), href)} className={cn("relative whitespace-nowrap font-semibold text-white underline decoration-white/40 underline-offset-4 before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']", focusRing)}>
      mira {year} <span aria-hidden="true">›</span>
    </Link>
  );
};
