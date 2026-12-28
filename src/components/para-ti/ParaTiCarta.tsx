"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CriticsPill } from "@/components/CriticsPill";
import { ArrowIcon, BookmarkIcon, CloseIcon, EyeIcon, PlayIcon, SparkIcon } from "@/components/para-ti/icons";
import type { DecisionTitle, useDecision } from "@/components/para-ti/useDecision";
import { cn } from "@/lib/cn";
import { PLATFORM_LABEL, PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import type { PideTitle } from "@/lib/pide/engine";
import { platformOpenHref, type WatchIds } from "@/lib/provider-links";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * The card in the middle, said in words (FIL-128): its genres, its name, the year, how long it
 * runs and its three scores, why Claude chose it, and what to do with it. «Abrir en …» opens the
 * title itself on the service when its id is known. Every action is one tap and can be undone.
 * A title the person asked Para ti to find says so first («La que buscas»).
 */

export const asDecisionTitle = (title: PideTitle): DecisionTitle => ({
  catalogId: title.key,
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  year: title.year,
  posterPath: title.posterPath,
});

/** Long names step down a size, so the block under the deck keeps its height. */
const nameSize = (name: string) => (name.length <= 18 ? "text-[28px]" : name.length <= 30 ? "text-[23px]" : "text-[20px]");

const runtimeLabel = (minutes: number | null) => {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours} h${rest > 0 ? ` ${rest} min` : ""}` : `${rest} min`;
};

/** «2013 · 2 h 33 min», or «2019 · Serie»: a series' runtime is one episode, which says little. */
export const metaLine = (title: Pick<PideTitle, "year" | "kind" | "runtimeMinutes">) =>
  [title.year, title.kind === "SERIES" ? "Serie" : runtimeLabel(title.runtimeMinutes)].filter(Boolean).join(" · ");

/** Each service's own id for the title (Wikidata via /api/titulos/enlaces), null while loading or when unknown. */
export const useWatchIds = (title: Pick<PideTitle, "key" | "kind" | "tmdbId">, wanted: boolean) => {
  const [found, setFound] = useState<{ key: string; ids: WatchIds } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    fetch(`/api/titulos/enlaces?kind=${title.kind}&tmdbId=${title.tmdbId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ids?: WatchIds } | null) => {
        if (live) setFound({ key: title.key, ids: data?.ids ?? {} });
      })
      .catch(() => {
        if (live) setFound({ key: title.key, ids: {} });
      });
    return () => {
      live = false;
    };
  }, [title.kind, title.tmdbId, title.key, wanted]);
  return found && found.key === title.key ? found.ids : null;
};

const STORE_VERB: Array<[RegExp, string]> = [
  [/^Renta en /, "Rentar en "],
  [/^Compra en /, "Comprar en "],
];

const storeLabel = (label: string) => STORE_VERB.reduce((text, [from, to]) => text.replace(from, to), label);

const Primary = ({ title }: { title: PideTitle }) => {
  const { tier, platform } = title.where;
  const streams = (tier === "mine" || tier === "stream") && platform != null;
  const ids = useWatchIds(title, streams);
  // The title itself when its id is known, else the service's search (or its home, for Disney+).
  const href = streams && platform ? platformOpenHref(platform, title.name, ids, title.kind) : null;
  if (href && platform) {
    const mine = tier === "mine";
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(mine ? "cine-cristal" : "cine-vidrio", "pt-abrir press-scale", focusRing)}
        aria-label={`${mine ? "Abrir" : "Ver"} ${title.name} en ${PLATFORM_SERVICE_LABEL[platform]}${mine ? "" : " (no es de tus plataformas)"}`}
        data-opens={ids && ids[platform as keyof WatchIds] ? "title" : "search"}
        data-para-ti="abrir"
      >
        <PlayIcon />
        <span className="pt-abrir-text">
          {mine ? "Abrir en" : "Ver en"} {PLATFORM_LABEL[platform]}
        </span>
      </a>
    );
  }
  const label = tier === "rent" || tier === "buy" ? storeLabel(title.where.label) : tier === "none" ? "Ver la ficha" : "Dónde verla";
  return (
    <Link href={previewFichaHref(title.kind, title.tmdbId)} className={cn("cine-vidrio pt-abrir press-scale", focusRing)} aria-label={`${label}: ficha de ${title.name}`} data-para-ti="abrir">
      <ArrowIcon />
      <span className="pt-abrir-text">{label}</span>
    </Link>
  );
};

type Decision = ReturnType<typeof useDecision>;

export const ParaTiCarta = ({ title, decision, found = null }: { title: PideTitle; decision: Decision; found?: string | null }) => {
  const target = asDecisionTitle(title);
  const busy = decision.isBusy(target.catalogId);
  const elsewhere = title.where.tier !== "mine";
  return (
    <div key={title.key} className="pt-carta" data-para-ti="info">
      <p className="pt-genero">
        {found ? (
          <>
            <span className="pt-hallada" data-para-ti="hallada">
              {found}
            </span>
            {" · "}
          </>
        ) : null}
        {title.genre ?? (title.kind === "SERIES" ? "Serie" : "Película")}
      </p>
      <h2 className={cn("pt-nombre", nameSize(title.name))}>{title.name}</h2>
      <div className="pt-meta">
        <span>{metaLine(title)}</span>
        <CriticsPill name={title.name} imdbRating={title.imdbRating} rtScore={title.rtScore} metascore={title.metascore} />
      </div>
      {elsewhere ? (
        <p className="pt-donde" data-para-ti="donde">
          {title.where.label}
          {title.where.tier === "stream" ? " · no es de las tuyas" : ""}
        </p>
      ) : null}
      {title.why ? (
        <p className="pt-porque">
          <span className="pt-porque-icon">
            <SparkIcon />
          </span>
          <span>{title.why}</span>
        </p>
      ) : null}
      <div className="pt-acciones" role="group" aria-label={`Qué hacer con ${title.name}`}>
        <Primary title={title} />
        <button
          type="button"
          className={cn("cine-disco press-scale", focusRing)}
          aria-label={title.saved ? "Ya está en tu Quiero ver" : "Guardar en Quiero ver"}
          title={title.saved ? "En tu Quiero ver" : "Guardar"}
          aria-pressed={title.saved}
          disabled={busy || title.saved}
          onClick={() => decision.save(target)}
          data-para-ti="guardar"
        >
          <BookmarkIcon filled={title.saved} />
        </button>
        <button type="button" className={cn("cine-disco press-scale", focusRing)} aria-label="Ya la vi" title="Ya la vi" disabled={busy} onClick={() => decision.seen(target)} data-para-ti="vista">
          <EyeIcon />
        </button>
        <button
          type="button"
          className={cn("cine-disco press-scale", focusRing)}
          aria-label="No me interesa"
          title="No me interesa"
          disabled={busy}
          onClick={() => decision.dismiss(target)}
          data-para-ti="descartar"
        >
          <CloseIcon />
        </button>
      </div>
      {/* The long press on the poster, for a keyboard: shown only when it has the focus. */}
      <button type="button" className={cn("pt-esta-noche", focusRing)} disabled={busy} onClick={() => decision.tonight(target)}>
        Dejarla para esta noche
      </button>
    </div>
  );
};
