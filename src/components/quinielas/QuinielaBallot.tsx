"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { vote } from "@/app/actions/quiniela";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { BackDisc } from "@/components/PageHeader";
import { PosterImage } from "@/components/PosterImage";
import type { CeremonyInfo } from "@/lib/quinielas/hub-core";
import {
  ballotSections,
  missingCategories,
  sectionStartIndex,
  startCategoryIndex,
  votedCount,
  type BallotCategory,
  type BallotSection,
} from "@/lib/quinielas/view";
import { showActionError } from "@/lib/toast-alerts";

type QuinielaBallotProps = {
  ceremony: CeremonyInfo;
  categories: BallotCategory[];
  initialVotes: Record<string, string>;
  /** `?c=` from the URL: reopen on that category. */
  askedCategory?: string | null;
  /** «domingo 10 de marzo, 5:00 p.m.» */
  closesLabel: string;
};

/**
 * La boleta de una quiniela (FIL-I51-2, posters and glass in FIL-137): one category at a time, one
 * vote each, changeable until the close. A vote shows at once and goes back to the previous one if
 * the server does not keep it.
 */
export const QuinielaBallot = ({ ceremony, categories, initialVotes, askedCategory, closesLabel }: QuinielaBallotProps) => {
  const base = `/extras/quinielas/${ceremony.id}`;
  const router = useRouter();
  const [votes, setVotes] = useState(initialVotes);
  const [index, setIndex] = useState(() => startCategoryIndex(categories, initialVotes, askedCategory));
  const [saving, setSaving] = useState(0);
  const inflight = useRef(new Set<Promise<unknown>>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const pending = useRef(new Map<string, number>());
  /** What the server holds: a vote that fails goes back here, never to another that also failed. */
  const kept = useRef<Record<string, string>>({ ...initialVotes });
  const [warn, setWarn] = useState(false);

  const category = categories[index]!;
  const total = categories.length;
  const voted = votedCount(categories, votes);
  const sections = ballotSections(categories, votes);
  const section: BallotSection = category.tv ? "tv" : "cine";
  const missing = missingCategories(categories, votes);
  const next = categories[index + 1];
  const previous = categories[index - 1];

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("c", category.id);
    window.history.replaceState(window.history.state, "", url);
    if (moved.current) {
      headingRef.current?.focus({ preventScroll: false });
      window.scrollTo({ top: 0 });
    }
  }, [category.id]);

  // Leaving with votes still on their way would lose them (actions run one after another).
  useEffect(() => {
    if (saving === 0) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  /** In-app links wait for the votes in flight, so «Tu boleta» never shows one as missing. */
  const afterSaved = (event: MouseEvent<HTMLAnchorElement>) => {
    if (inflight.current.size === 0) {
      return;
    }
    event.preventDefault();
    const href = event.currentTarget.getAttribute("href") ?? `${base}/boleta`;
    void Promise.allSettled([...inflight.current]).then(() => router.push(href));
  };

  const go = (to: number) => {
    moved.current = true;
    setWarn(false);
    setIndex(to);
  };

  const choose = (nomineeId: string) => {
    const categoryId = category.id;
    if (votes[categoryId] === nomineeId) {
      return;
    }
    const attempt = (pending.current.get(categoryId) ?? 0) + 1;
    pending.current.set(categoryId, attempt);
    setVotes((current) => ({ ...current, [categoryId]: nomineeId }));
    setSaving((count) => count + 1);
    const run = (async () => {
      const result = await vote(ceremony.id, categoryId, nomineeId).catch(() => null);
      setSaving((count) => count - 1);
      if (result?.ok) kept.current[categoryId] = nomineeId;
      if (result?.ok || pending.current.get(categoryId) !== attempt) {
        return;
      }
      // Only the latest tap of a category may roll it back.
      setVotes((current) => {
        const restored = { ...current };
        const saved = kept.current[categoryId];
        if (saved === undefined) delete restored[categoryId];
        else restored[categoryId] = saved;
        return restored;
      });
      if (result?.reason === "cerrada") {
        showActionError({ title: "La boleta ya cerró", description: "Empezó la ceremonia: ya no se pueden cambiar votos." });
        router.refresh();
      } else {
        showActionError({ title: "No se guardó tu voto", description: kept.current[categoryId] ? "Se quedó el que tenías. Vuelve a intentarlo." : "Revisa tu conexión y vuelve a tocarla." });
      }
    })();
    inflight.current.add(run);
    void run.finally(() => inflight.current.delete(run));
  };

  return (
    <div className="contents">
      <header className="ex-cabeza">
        <BackDisc href="/extras/quinielas" label="Volver a las quinielas" />
        <div>
          <p className="text-[17px] font-semibold leading-[22px]">
            {ceremony.awardName} {ceremony.year}
          </p>
          <p className="qn-nota ex-num">
            Categoría {index + 1} de {total}
          </p>
        </div>
        <Link href={`${base}/boleta`} onClick={afterSaved} className="ex-vidrio ex-boton is-chico ex-toca">
          Tu boleta
        </Link>
      </header>

      {sections.split ? (
        <div role="group" aria-label="Cine o Televisión" className="qn-tramos" data-quiniela-sections>
          {(["cine", "tv"] as const).map((key) => (
            <button key={key} type="button" aria-pressed={section === key} data-section={key} onClick={() => go(sectionStartIndex(categories, votes, key))}>
              {key === "cine" ? "Cine" : "Televisión"}
              <span className="ex-num">
                {sections[key].voted}/{sections[key].total}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div>
        <h1 ref={headingRef} tabIndex={-1} id="quiniela-categoria" className="ex-sf text-balance text-[28px] leading-[1.08] outline-none">
          {category.label}
        </h1>
        <p className="qn-dice mt-1.5">Vota hasta el {closesLabel}</p>
      </div>

      <div role="group" aria-labelledby="quiniela-categoria" className="qn-muro" data-quiniela-nominees data-votada={votes[category.id] ? "" : undefined}>
        {category.nominees.map((nominee) => {
          const on = votes[category.id] === nominee.id;
          return (
            <button key={nominee.id} type="button" aria-pressed={on} data-nominee={nominee.id} onClick={() => choose(nominee.id)} className="qn-pieza ex-toca">
              <span className="qn-cartel">
                <span className="ex-poster">
                  <PosterImage name={nominee.name} posterPath={nominee.posterPath} tmdbSize="w342" sizes="(max-width: 480px) 30vw, 140px" ratio="fill" />
                </span>
                {on ? (
                  <span className="qn-palomita" aria-hidden="true">
                    <Trazo name="ok" size={18} />
                  </span>
                ) : null}
              </span>
              <span className="qn-pieza-texto" lang="es">
                <b>{nominee.name}</b>
                {nominee.detail ? <span>{nominee.detail}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className="qn-barra" data-quiniela-bar>
        {warn && missing.length > 0 ? (
          <div role="alert" className="qn-aviso" data-quiniela-warning>
            <p>
              Te {missing.length === 1 ? "falta 1 categoría" : `faltan ${missing.length} categorías`} por votar
              {sections.split ? ` (Cine ${sections.cine.total - sections.cine.voted}, Televisión ${sections.tv.total - sections.tv.voted})` : ""}.
            </p>
            <div className="qn-botones">
              <button type="button" onClick={() => go(categories.indexOf(missing[0]!))} className="ex-cristal ex-boton is-chico ex-toca">
                Votar las que faltan
              </button>
              <Link href={`${base}/boleta`} onClick={afterSaved} className="ex-vidrio ex-boton is-chico ex-toca">
                Verla así
              </Link>
            </div>
          </div>
        ) : null}
        <div className="qn-lleva">
          <span
            className="qn-avance"
            role="progressbar"
            aria-label="Categorías votadas"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={voted}
          >
            <span style={{ width: `${(voted / total) * 100}%` }} />
          </span>
          <span className="ex-num" data-quiniela-count data-saving={saving > 0 || undefined} aria-live="polite">
            {saving > 0 ? "Guardando… " : null}
            <b>{voted}</b> de {total}
          </span>
        </div>
        <div className="qn-botones">
          <button type="button" onClick={() => go(index - 1)} disabled={!previous} aria-label="Anterior" className="ex-vidrio qn-disco ex-toca">
            <Trazo name="atras" size={22} />
          </button>
          {next ? (
            <button type="button" onClick={() => go(index + 1)} aria-label={`Siguiente: ${next.short.toLowerCase()}`} className="ex-cristal ex-boton ex-toca">
              Siguiente
              <Trazo name="sig" size={18} />
            </button>
          ) : missing.length > 0 ? (
            <button type="button" onClick={() => setWarn(true)} className="ex-cristal ex-boton ex-toca">
              Ver tu boleta
            </button>
          ) : (
            <Link href={`${base}/boleta`} onClick={afterSaved} className="ex-cristal ex-boton ex-toca">
              Ver tu boleta
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
