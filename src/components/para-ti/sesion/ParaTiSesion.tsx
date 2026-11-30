"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { readTypedParaTi } from "@/app/actions/sesion";
import { PosterImage } from "@/components/PosterImage";
import { CenterCard } from "@/components/para-ti/CenterCard";
import { ParaTiShelf } from "@/components/para-ti/ParaTiShelf";
import { paraTiMeta } from "@/components/para-ti/ParaTiPoster";
import { platformHref, useDecision } from "@/components/para-ti/sesion/useDecision";
import { ROUND, useSesion, type Context, type Kind, type Sesion } from "@/components/para-ti/sesion/useSesion";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { DIALS, type Bet, type Step } from "@/lib/sesion/engine";
import { unpackCandidates, type PackedCandidates } from "@/lib/sesion/payload";
import type { ShelfTitle } from "@/lib/sesion/titles";
import { typedSteps } from "@/lib/sesion/typed";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * FIL-I65-5 · Para ti as a session. La lectura opens on three bets and the first question (it
 * never states a mood it was not told); Adivina asks one two-option question per screen; the
 * result is a short shelf with one title in front; Afinar tunes from a title; Decidir ends it;
 * «Ver todas» is the shelf, the only deep view. Every answer reorders in the browser.
 */

type View = { name: "lectura" } | { name: "adivina" } | { name: "resultado" } | { name: "todas" } | { name: "afinar"; id: string } | { name: "decidir"; id: string };

const BET_LABEL: Record<Bet["kind"], string> = {
  segura: "La segura",
  guardada: "La tenías guardada",
  sorpresa: "La sorpresa",
  otra: "Otra apuesta",
};

const dialOf = new Map(DIALS.map((dial) => [dial.key, dial]));
const pill = "sesion-pill";

export type ParaTiSesionProps = {
  packed: PackedCandidates;
  cold: boolean;
  noPlatforms: boolean;
  aiOn: boolean;
  /** Steps that open the session already applied (an old `?antojo=` link). */
  startSteps?: Step[];
};

export const ParaTiSesion = ({ packed, cold, noPlatforms, aiOn, startSteps = [] }: ParaTiSesionProps) => {
  const all = useMemo(() => unpackCandidates(packed), [packed]);
  const sesion = useSesion(all, { context: { onlyMine: !noPlatforms, kind: "all", maxMinutes: null }, steps: startSteps });
  const [view, setView] = useState<View>({ name: "lectura" });
  const decision = useDecision(sesion);
  const top = useRef<HTMLDivElement>(null);
  const go = (next: View) => {
    setView(next);
    top.current?.scrollIntoView({ block: "start" });
  };

  const byId = (id: string) => sesion.pool.candidates.findIndex((candidate) => candidate.id === id);
  const empty = sesion.order.length === 0;

  let body: ReactNode;
  if (all.length === 0) body = <NothingYet noPlatforms={noPlatforms} />;
  else if (empty) body = <NothingLeft sesion={sesion} />;
  else if (view.name === "decidir" && byId(view.id) >= 0) body = <Decidir sesion={sesion} index={byId(view.id)} decision={decision} go={go} />;
  else if (view.name === "afinar" && byId(view.id) >= 0) body = <Afinar sesion={sesion} index={byId(view.id)} go={go} />;
  else if (view.name === "adivina") body = <Adivina sesion={sesion} go={go} />;
  else if (view.name === "resultado") body = <Resultado sesion={sesion} go={go} />;
  else if (view.name === "todas") body = <Todas sesion={sesion} go={go} />;
  else body = <Lectura sesion={sesion} cold={cold} noPlatforms={noPlatforms} aiOn={aiOn} go={go} />;

  return (
    <div ref={top} className="sesion mx-auto w-full max-w-3xl scroll-mt-24" data-view={view.name}>
      {body}
    </div>
  );
};

// ── Shared pieces ─────────────────────────────────────────────────────────────────────

const ContextChips = ({ sesion, noPlatforms }: { sesion: Sesion; noPlatforms: boolean }) => {
  const set = (change: Partial<Context>) => sesion.setContext({ ...sesion.context, ...change });
  const kinds: Array<[Kind, string]> = [
    ["all", "Películas y series"],
    ["MOVIE", "Películas"],
    ["SERIES", "Series"],
  ];
  const times: Array<[number | null, string]> = [
    [null, "Sin prisa"],
    [100, "Hasta 1 h 40"],
    [120, "Hasta 2 h"],
  ];
  return (
    <div className="sesion-chips" role="group" aria-label="Para esta noche">
      {noPlatforms ? null : (
        <button type="button" aria-pressed={sesion.context.onlyMine} onClick={() => set({ onlyMine: !sesion.context.onlyMine })} className={cn(pill, focusRing)}>
          {sesion.context.onlyMine ? "Tus plataformas" : "Todas las plataformas"}
        </button>
      )}
      <button
        type="button"
        onClick={() => set({ kind: kinds[(kinds.findIndex(([kind]) => kind === sesion.context.kind) + 1) % kinds.length]![0] })}
        className={cn(pill, focusRing)}
        aria-label={`Tipo: ${kinds.find(([kind]) => kind === sesion.context.kind)![1]}. Cambiar`}
      >
        {kinds.find(([kind]) => kind === sesion.context.kind)![1]}
      </button>
      <button
        type="button"
        onClick={() => set({ maxMinutes: times[(times.findIndex(([minutes]) => minutes === sesion.context.maxMinutes) + 1) % times.length]![0] })}
        className={cn(pill, focusRing)}
        aria-label={`Tiempo: ${times.find(([minutes]) => minutes === sesion.context.maxMinutes)![1]}. Cambiar`}
      >
        {times.find(([minutes]) => minutes === sesion.context.maxMinutes)![1]}
      </button>
    </div>
  );
};

const Meta = ({ title }: { title: ShelfTitle }) => (
  <span className="sesion-meta">{[paraTiMeta(title), title.platform ? PLATFORM_SERVICE_LABEL[title.platform] : null].filter(Boolean).join(" · ")}</span>
);

const BetCard = ({ title, label, onOpen }: { title: ShelfTitle; label: string; onOpen: () => void }) => (
  <li className="sesion-bet">
    <button type="button" onClick={onOpen} className={cn("sesion-bet-button", focusRing)} aria-label={`${label}: ${title.name}. Ver opciones`}>
      <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-bet-poster" sizes="72px" tmdbSize="w185" />
      <span className="sesion-bet-text">
        <span className="sesion-slot">{label}</span>
        <span className="sesion-bet-name">{title.name}</span>
        <Meta title={title} />
        {title.reason ? <span className="sesion-why">{title.reason}</span> : null}
      </span>
    </button>
  </li>
);

/** The question with two picture options built from real candidates, «Me da igual» under it. */
const QuestionBlock = ({ sesion, onAnswered, big = false }: { sesion: Sesion; onAnswered?: () => void; big?: boolean }) => {
  const question = sesion.question;
  if (!question) return null;
  const values = sesion.pool.dials.get(question.dial)!;
  const examples = (high: boolean) =>
    sesion.order
      .filter((at) => {
        const value = values[at]!;
        return !Number.isNaN(value) && (high ? value >= question.split : value < question.split);
      })
      .slice(0, 2)
      .map((at) => sesion.pool.candidates[at]!);
  const choose = (side: "high" | "low" | "skip") => {
    sesion.answer(side);
    onAnswered?.();
  };
  const option = (high: boolean) => {
    const label = question.sides[high ? 1 : 0];
    const titles = examples(high);
    return (
      <button type="button" onClick={() => choose(high ? "high" : "low")} className={cn("sesion-option", focusRing)} aria-label={`${label}${titles.length ? `, como ${titles.map((title) => title.name).join(" o ")}` : ""}`}>
        <span className="sesion-option-posters" aria-hidden="true">
          {titles.map((title) => (
            <PosterImage key={title.id} name={title.name} posterPath={title.posterPath} className="sesion-option-poster" sizes="64px" tmdbSize="w185" />
          ))}
        </span>
        <span className="sesion-option-label">{label}</span>
        <span className="sesion-option-names">{titles.map((title) => title.name).join(" · ")}</span>
      </button>
    );
  };
  return (
    <section className={cn("sesion-question", big && "is-big")} aria-labelledby="sesion-q">
      <h2 id="sesion-q" className="sesion-q">
        {big ? `¿${question.label}?` : "¿Hoy cuál?"}
      </h2>
      <div className="sesion-options">
        {option(false)}
        {option(true)}
      </div>
      <button type="button" onClick={() => choose("skip")} className={cn("sesion-skip", focusRing)}>
        Me da igual
      </button>
    </section>
  );
};

/** The answers so far, as chips: tapping one takes that answer back. */
const AnsweredChips = ({ sesion }: { sesion: Sesion }) => {
  const chips = sesion.steps.flatMap((step, at) => {
    if (step.kind === "answer") return [{ at, label: dialOf.get(step.dial)!.sides[step.side === "high" ? 1 : 0] }];
    if (step.kind === "skip") return [{ at, label: `${dialOf.get(step.dial)!.label}: me da igual` }];
    if (step.kind === "react") {
      const name = sesion.pool.candidates.find((candidate) => candidate.id === step.id)?.name ?? "ese título";
      return [{ at, label: `${step.more ? "Más" : "Menos"} como ${name}` }];
    }
    if (step.kind === "limit") return [{ at, label: [step.maxRuntime ? `hasta ${step.maxRuntime} min` : null, step.yearFrom || step.yearTo ? `${step.yearFrom ?? "…"}–${step.yearTo ?? "…"}` : null].filter(Boolean).join(", ") }];
    return [];
  });
  if (chips.length === 0) return null;
  return (
    <ul className="sesion-chips" aria-label="Lo que respondiste (toca para deshacer)">
      {chips.map((chip) => (
        <li key={chip.at}>
          <button type="button" onClick={() => sesion.undoStep(chip.at)} className={cn(pill, "is-on", focusRing)} aria-label={`Deshacer: ${chip.label}`}>
            {chip.label} <span aria-hidden="true">×</span>
          </button>
        </li>
      ))}
    </ul>
  );
};

const InPlay = ({ sesion }: { sesion: Sesion }) => (
  <p className="sesion-count" aria-live="polite">
    <b>{sesion.playing}</b> en juego de {sesion.pool.candidates.length}
  </p>
);

const Back = ({ onClick, label = "Volver" }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} className={cn("sesion-back", focusRing)}>
    <span aria-hidden="true">←</span> {label}
  </button>
);

// ── La lectura ────────────────────────────────────────────────────────────────────────

const Lectura = ({ sesion, cold, noPlatforms, aiOn, go }: { sesion: Sesion; cold: boolean; noPlatforms: boolean; aiOn: boolean; go: (view: View) => void }) => {
  const bets = sesion.bets.map((bet) => ({ bet, title: sesion.titleAt(bet.index, bet.kind) }));
  useBetsShown(sesion, bets);
  return (
    <div className="sesion-lectura">
      <header className="avatar-room">
        <p className="para-ti-eyebrow">Para ti</p>
        <h1 className="sesion-title">{sesion.steps.length > 0 ? "Así va tu noche." : "Tres apuestas para empezar."}</h1>
      </header>
      <ContextChips sesion={sesion} noPlatforms={noPlatforms} />
      {noPlatforms ? (
        <p className="para-ti-notice" role="status">
          Ves todo lo que hay en México.{" "}
          <Link href="/perfil" className={cn("font-medium text-paper underline decoration-white/30 underline-offset-4", focusRing)}>
            Elige tus plataformas
          </Link>{" "}
          y te mostramos solo lo que puedes ver.
        </p>
      ) : null}
      {cold ? (
        <p className="para-ti-notice" role="status">
          Aún te conozco poco: estas apuestas salen de lo mejor del catálogo. Responde y afino.
        </p>
      ) : null}
      <AnsweredChips sesion={sesion} />
      <ol className="sesion-bets" aria-label="Tres apuestas">
        {bets.map(({ bet, title }) => (
          <BetCard key={title.catalogId} title={title} label={BET_LABEL[bet.kind]} onOpen={() => go({ name: "decidir", id: title.catalogId })} />
        ))}
      </ol>
      <QuestionBlock sesion={sesion} onAnswered={() => go({ name: "adivina" })} />
      {aiOn ? <TypedRequest sesion={sesion} onDone={() => go({ name: "resultado" })} /> : null}
      <div className="sesion-row">
        <button type="button" onClick={() => go({ name: "todas" })} className={cn("sesion-link", focusRing)}>
          Ver todas ({sesion.order.length}) <span aria-hidden="true">→</span>
        </button>
        <Link href="/perfil/gusto" className={cn("sesion-link", focusRing)}>
          Tu gusto
        </Link>
      </div>
    </div>
  );
};

/** Bets shown are logged once per set (FIL-IDEA30 learns from what was offered and ignored). */
const useBetsShown = (sesion: Sesion, bets: Array<{ bet: Bet; title: ShelfTitle }>) => {
  const key = bets.map(({ title }) => title.catalogId).join(",");
  const { log } = sesion;
  useEffect(() => {
    if (!key) return;
    key.split(",").forEach((id, slot) => log({ kind: "bet_shown", key: id, position: slot + 1 }));
  }, [key, log]);
};

const TypedRequest = ({ sesion, onDone }: { sesion: Sesion; onDone: () => void }) => {
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || text.trim().length < 2) return;
    setPending(true);
    setError(null);
    try {
      const result = await readTypedParaTi(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      sesion.log({ kind: "typed" });
      const medians = (dial: string) => {
        const values = [...(sesion.pool.dials.get(dial) ?? [])].filter((value) => !Number.isNaN(value)).sort((a, b) => a - b);
        return values.length > 0 ? values[Math.floor(values.length / 2)]! : 0;
      };
      sesion.applySteps(typedSteps(result.reading, medians));
      setText("");
      onDone();
    } catch {
      setError("No pude leer eso ahora. Responde las preguntas mientras tanto.");
    } finally {
      setPending(false);
    }
  };
  return (
    <form onSubmit={submit} className="sesion-typed">
      <label htmlFor="sesion-typed" className="sr-only">
        Dime qué se te antoja
      </label>
      <input
        id="sesion-typed"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={200}
        placeholder="Dime qué se te antoja…"
        autoComplete="off"
        className={cn("sesion-input", focusRing)}
      />
      <button type="submit" disabled={pending || text.trim().length < 2} className={cn("para-ti-cta", focusRing)}>
        {pending ? "Leyendo…" : "Adivina"}
      </button>
      {error ? (
        <p className="sesion-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
};

// ── Adivina and the result ────────────────────────────────────────────────────────────

const Adivina = ({ sesion, go }: { sesion: Sesion; go: (view: View) => void }) => {
  const answered = sesion.asked;
  const done = !sesion.question || answered >= ROUND;
  if (done) return <Resultado sesion={sesion} go={go} />;
  return (
    <div className="sesion-adivina">
      <div className="sesion-top avatar-room">
        <Back onClick={() => go({ name: "lectura" })} />
        <span className="sesion-step">
          {answered + 1} de {ROUND}
        </span>
      </div>
      <div className="sesion-dots" aria-hidden="true">
        {Array.from({ length: ROUND }, (_, at) => (
          <i key={at} className={cn(at < answered && "is-done")} />
        ))}
      </div>
      <QuestionBlock sesion={sesion} big />
      <InPlay sesion={sesion} />
      <AnsweredChips sesion={sesion} />
      <button type="button" onClick={() => go({ name: "resultado" })} className={cn("sesion-link", focusRing)}>
        Ya, muéstrame <span aria-hidden="true">→</span>
      </button>
    </div>
  );
};

const SHORT_SHELF = 12;

const Resultado = ({ sesion, go }: { sesion: Sesion; go: (view: View) => void }) => {
  const titles = sesion.order.slice(0, SHORT_SHELF).map((at) => sesion.titleAt(at));
  const front = titles[0]!;
  return (
    <div className="sesion-resultado">
      <div className="sesion-top avatar-room">
        <Back onClick={() => go({ name: "lectura" })} label="Inicio" />
        <InPlay sesion={sesion} />
      </div>
      <h1 className="sesion-title">Creo que es esta.</h1>
      <AnsweredChips sesion={sesion} />
      <Hero title={front} onChoose={() => go({ name: "decidir", id: front.catalogId })} />
      <ShelfOf sesion={sesion} titles={titles.slice(1)} label="Las que siguen" go={go} />
      <div className="sesion-row">
        {sesion.question ? (
          <button type="button" onClick={() => go({ name: "adivina" })} className={cn("sesion-link", focusRing)}>
            Una pregunta más
          </button>
        ) : null}
        <button type="button" onClick={() => go({ name: "todas" })} className={cn("sesion-link", focusRing)}>
          Ver todas <span aria-hidden="true">→</span>
        </button>
        <button type="button" onClick={() => sesion.reset()} className={cn("sesion-link", focusRing)}>
          Empezar de nuevo
        </button>
      </div>
    </div>
  );
};

const Hero = ({ title, onChoose }: { title: ShelfTitle; onChoose: () => void }) => (
  <button type="button" onClick={onChoose} className={cn("sesion-hero", focusRing)} aria-label={`${title.name}. Decidir`}>
    <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-hero-poster" sizes="120px" priority />
    <span className="sesion-hero-text">
      <span className="sesion-hero-name">{title.name}</span>
      <Meta title={title} />
      {title.reason ? <span className="sesion-why">{title.reason}</span> : null}
    </span>
  </button>
);

/** The shelf (Para ti's only deep view) over some titles of the session; the centred one can be chosen. */
const ShelfOf = ({ sesion, titles, label, go }: { sesion: Sesion; titles: ShelfTitle[]; label: string; go: (view: View) => void }) => {
  if (titles.length === 0) return null;
  return (
    <ParaTiShelf
      titles={titles}
      label={label}
      memoryKey={`sesion:${label}`}
      lean={1}
      renderCenter={(title) => (
        <CenterCard title={title}>
          <div className="para-ti-actions" role="group" aria-label={`Acciones para ${title.name}`}>
            <button type="button" onClick={() => go({ name: "decidir", id: title.catalogId })} className={cn("para-ti-action is-primary", focusRing)}>
              Elegir
            </button>
            <button
              type="button"
              onClick={() => {
                sesion.react(title.catalogId, true);
              }}
              className={cn("para-ti-action", focusRing)}
            >
              Más así
            </button>
            <button type="button" onClick={() => sesion.react(title.catalogId, false)} className={cn("para-ti-action is-quiet", focusRing)}>
              Menos así
            </button>
          </div>
        </CenterCard>
      )}
    />
  );
};

const Todas = ({ sesion, go }: { sesion: Sesion; go: (view: View) => void }) => {
  const titles = sesion.order.slice(0, 240).map((at) => sesion.titleAt(at));
  return (
    <div className="sesion-todas">
      <div className="sesion-top avatar-room">
        <Back onClick={() => go({ name: "lectura" })} />
        <InPlay sesion={sesion} />
      </div>
      <h1 className="sesion-title">Todas, en tu orden.</h1>
      <AnsweredChips sesion={sesion} />
      <ShelfOf sesion={sesion} titles={titles} label="Todas" go={go} />
    </div>
  );
};

// ── Afinar ────────────────────────────────────────────────────────────────────────────

const STOPS = [-2, -1, 0, 1, 2] as const;

/** «más tierna», but «sin romance» and «con filo» read on their own. */
const chipLabel = (side: string) => (/^(sin|con|para|poco|muy)\b/i.test(side) ? side.toLowerCase() : `más ${side.toLowerCase()}`);

/** «Más así, pero…»: chips from what is left near the title, each with how many it opens, and two five-stop dials. */
const Afinar = ({ sesion, index, go }: { sesion: Sesion; index: number; go: (view: View) => void }) => {
  const anchor = sesion.pool.candidates[index]!;
  const title = sesion.titleAt(index);
  const [stops, setStops] = useState<Record<string, number>>({});
  const reacted = sesion.steps.some((step) => step.kind === "react" && step.id === anchor.id && step.more);
  const near = useMemo(() => sesion.order.slice(0, 120).filter((at) => at !== index), [sesion.order, index]);
  const chips = useMemo(() => {
    const out: Array<{ dial: string; side: "high" | "low"; label: string; count: number; split: number }> = [];
    for (const dial of DIALS) {
      const values = sesion.pool.dials.get(dial.key)!;
      const own = values[index]!;
      if (Number.isNaN(own) || sesion.steps.some((step) => "dial" in step && step.dial === dial.key)) continue;
      for (const high of [true, false]) {
        const count = near.filter((at) => {
          const value = values[at]!;
          return !Number.isNaN(value) && (high ? value > own + 0.5 : value < own - 0.5);
        }).length;
        if (count >= 3) out.push({ dial: dial.key, side: high ? "high" : "low", label: chipLabel(dial.sides[high ? 1 : 0]), count, split: high ? own + 0.5 : own - 0.5 });
      }
    }
    return out.sort((a, b) => b.count - a.count).slice(0, 6);
  }, [sesion.pool, sesion.steps, near, index]);
  const dials = chips.map((chip) => chip.dial).filter((dial, at, list) => list.indexOf(dial) === at).slice(0, 2);
  const setStop = (dial: string, stop: number) => {
    const previous = stops[dial] ?? 0;
    setStops({ ...stops, [dial]: stop });
    const values = sesion.pool.dials.get(dial)!;
    const own = values[index]!;
    // A dial is one answer: the old stop is taken back, the new one (if any) applied.
    const at = sesion.steps.findLastIndex((step) => step.kind === "answer" && step.dial === dial);
    if (previous !== 0 && at >= 0) sesion.undoStep(at);
    if (stop !== 0) sesion.applySteps([{ kind: "answer", dial, side: stop > 0 ? "high" : "low", split: own + (stop > 0 ? 1 : -1) * (Math.abs(stop) - 1) * 0.5 }]);
  };
  const results = sesion.order.filter((at) => at !== index).slice(0, 24).map((at) => sesion.titleAt(at));
  return (
    <div className="sesion-afinar">
      <div className="sesion-top avatar-room">
        <Back onClick={() => go({ name: "decidir", id: anchor.id })} />
        <InPlay sesion={sesion} />
      </div>
      <div className="sesion-anchor">
        <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-anchor-poster" sizes="48px" tmdbSize="w185" />
        <div className="min-w-0">
          <p className="sesion-meta">Más como</p>
          <p className="sesion-bet-name">{title.name}</p>
        </div>
        {reacted ? null : (
          <button type="button" onClick={() => sesion.react(anchor.id, true)} className={cn("para-ti-cta", focusRing)}>
            Más así
          </button>
        )}
      </div>
      <p className="sesion-meta">pero…</p>
      <div className="sesion-chips" role="group" aria-label="Pero…">
        {chips.map((chip) => (
          <button
            key={`${chip.dial}-${chip.side}`}
            type="button"
            onClick={() => sesion.applySteps([...(reacted ? [] : [{ kind: "react" as const, id: anchor.id, more: true }]), { kind: "answer", dial: chip.dial, side: chip.side, split: chip.split }])}
            className={cn(pill, focusRing)}
          >
            {chip.label} · {chip.count}
          </button>
        ))}
      </div>
      {dials.map((dial) => {
        const def = dialOf.get(dial)!;
        const current = stops[dial] ?? 0;
        return (
          <fieldset key={dial} className="sesion-dial">
            <legend className="sr-only">{def.label}</legend>
            <span>{def.sides[0]}</span>
            <span className="sesion-dial-stops">
              {STOPS.map((stop) => (
                <button
                  key={stop}
                  type="button"
                  aria-pressed={current === stop}
                  aria-label={`${def.label}: ${stop === 0 ? "como esta" : stop < 0 ? `${Math.abs(stop) === 2 ? "mucho más" : "más"} ${def.sides[0].toLowerCase()}` : `${stop === 2 ? "mucho más" : "más"} ${def.sides[1].toLowerCase()}`}`}
                  onClick={() => setStop(dial, stop)}
                  className={cn("sesion-stop", current === stop && "is-on", focusRing)}
                />
              ))}
            </span>
            <span>{def.sides[1]}</span>
          </fieldset>
        );
      })}
      <AnsweredChips sesion={sesion} />
      <ShelfOf sesion={sesion} titles={results} label="Afinadas" go={go} />
    </div>
  );
};

// ── Decidir ───────────────────────────────────────────────────────────────────────────

const Decidir = ({ sesion, index, decision, go }: { sesion: Sesion; index: number; decision: ReturnType<typeof useDecision>; go: (view: View) => void }) => {
  const title = sesion.titleAt(index);
  const href = platformHref(title);
  const leave = () => go({ name: "resultado" });
  return (
    <div className="sesion-decidir">
      <div className="sesion-top avatar-room">
        <Back onClick={() => go({ name: "lectura" })} />
      </div>
      <p className="para-ti-eyebrow">Tu elección de hoy</p>
      <div className="sesion-big">
        <Link href={previewFichaHref(title.kind, title.tmdbId)} className={cn("block", focusRing)} aria-label={`Ficha de ${title.name}`}>
          <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-big-poster" sizes="160px" priority />
        </Link>
        <div className="min-w-0">
          <h1 className="sesion-big-name">{title.name}</h1>
          <Meta title={title} />
          {title.imdbRating != null ? <p className="sesion-meta">IMDb {title.imdbRating.toFixed(1)}</p> : null}
        </div>
      </div>
      {title.reason ? <p className="sesion-why is-big">{title.reason}</p> : null}
      <div className="sesion-decide">
        {href && title.platform ? (
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => decision.opened(title)} className={cn("para-ti-cta sesion-open", focusRing)}>
            Abrir en {PLATFORM_SERVICE_LABEL[title.platform]}
          </a>
        ) : (
          <Link href={previewFichaHref(title.kind, title.tmdbId)} className={cn("para-ti-cta sesion-open", focusRing)}>
            Dónde verla
          </Link>
        )}
        <div className="sesion-decide-row">
          <button type="button" disabled={decision.busy != null} onClick={() => decision.tonight(title, leave)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Esta noche
          </button>
          <button type="button" disabled={decision.busy != null} onClick={() => decision.save(title, leave)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Guardar
          </button>
          <button type="button" disabled={decision.busy != null} onClick={() => decision.seen(title, leave)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Ya la vi
          </button>
        </div>
      </div>
      <div className="sesion-row">
        <button type="button" onClick={() => go({ name: "afinar", id: title.catalogId })} className={cn("sesion-link", focusRing)}>
          Más así, pero… <span aria-hidden="true">→</span>
        </button>
        <button type="button" disabled={decision.busy != null} onClick={() => decision.dismiss(title, leave)} className={cn("sesion-link is-quiet", focusRing)}>
          No me interesa
        </button>
      </div>
    </div>
  );
};

// ── Empty states ──────────────────────────────────────────────────────────────────────

export const NothingYet = ({ noPlatforms }: { noPlatforms: boolean }) => (
  <div className="para-ti-empty" role="status">
    <p className="font-serif text-2xl text-paper">Todavía no hay qué proponerte</p>
    <p className="mt-2 text-sm text-fog">
      {noPlatforms ? "Elige tus plataformas en tu perfil y vuelve." : "El catálogo se está llenando. Vuelve en un rato."}
    </p>
  </div>
);

export const NothingLeft = ({ sesion }: { sesion: Sesion }) => (
  <div className="para-ti-empty" role="status">
    <p className="font-serif text-2xl text-paper">Con eso no queda nada</p>
    <p className="mt-2 text-sm text-fog">Deshaz la última respuesta o cambia el tiempo y las plataformas.</p>
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {sesion.steps.length > 0 ? (
        <button type="button" onClick={() => sesion.undoStep(sesion.steps.length - 1)} className={cn("para-ti-cta", focusRing)}>
          Deshacer la última
        </button>
      ) : null}
      <button type="button" onClick={() => sesion.setContext({ onlyMine: false, kind: "all", maxMinutes: null })} className={cn("para-ti-cta is-ghost", focusRing)}>
        Quitar filtros
      </button>
    </div>
  </div>
);

