"use client";

import Link from "next/link";
import { PlatformLogo } from "@/components/PlatformLogo";
import type { Platform } from "@/db/enums";
import { cn } from "@/lib/cn";
import { onlyKindOf, toggleOnly, togglePref, type ParaTiPrefs } from "@/lib/pide/prefs";
import { focusRing } from "@/lib/ui";

const LOGOS_MAX = 5;

/** «Mis plataformas» as its logos, «Películas» and «Series»: remembered, and the same on every Para ti page. */
export const Filtros = ({ platforms, prefs, onChange }: { platforms: readonly Platform[]; prefs: ParaTiPrefs; onChange: (next: ParaTiPrefs) => void }) => {
  const only = onlyKindOf(prefs);
  const chip = cn("cine-vidrio is-chico fl-chip", focusRing);
  return (
    <div className="fl-filtros" role="group" aria-label="Qué mostrar">
      {platforms.length > 0 ? (
        <button type="button" className={cn(chip, "is-logos")} aria-label="Solo mis plataformas" title="Solo mis plataformas" aria-pressed={prefs.mine} onClick={() => onChange(togglePref(prefs, "mine"))} data-para-ti="mis-plataformas">
          {platforms.slice(0, LOGOS_MAX).map((platform) => (
            <PlatformLogo key={platform} platform={platform} size={22} className="fl-chip-logo rounded-[6px]" />
          ))}
          {platforms.length > LOGOS_MAX ? <span className="pl-1.5">+{platforms.length - LOGOS_MAX}</span> : null}
        </button>
      ) : (
        <Link href="/perfil" className={chip} data-para-ti="elige-plataformas">
          Tus plataformas
        </Link>
      )}
      <button type="button" className={chip} aria-pressed={only === "movies"} onClick={() => onChange(toggleOnly(prefs, "movies"))} data-para-ti="peliculas">
        Películas
      </button>
      <button type="button" className={chip} aria-pressed={only === "series"} onClick={() => onChange(toggleOnly(prefs, "series"))} data-para-ti="series">
        Series
      </button>
    </div>
  );
};
