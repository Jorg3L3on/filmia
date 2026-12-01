"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PosterImage } from "@/components/PosterImage";
import { ParaTiShelf } from "@/components/para-ti/ParaTiShelf";
import { useDecision, type DecisionHost } from "@/components/para-ti/sesion/useDecision";
import { cn } from "@/lib/cn";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import type { PideLine, PideTitle } from "@/lib/pide/engine";
import { frontFirst, type WhereTier } from "@/lib/pide/match";
import type { PideKind } from "@/lib/pide/request";
import { platformOpenHref, type WatchIds } from "@/lib/provider-links";
import type { ShelfTitle } from "@/lib/sesion/titles";
import { previewFichaHref } from "@/lib/title-preview";
import { focusRing } from "@/lib/ui";

/**
 * FIL-I66 · Para ti asks Claude. It opens on «Para ti hoy»: Claude's picks for the person today
 * (made on the first visit of the day and kept), so the page is never empty. Under them, the
 * person says what they want or taps an example; Claude's first pick comes in front with why and
 * where to see it, two more beside it, the rest on the shelf. «¿Algo distinto?» refines with what
 * was said and shown. Decidir opens the title itself on its service when its id is known.
 */

const EXAMPLES = [
  "Algo que me tenga al borde del asiento",
  "Para reír sin pensar",
  "Una joya que casi nadie conoce",
  "Corta, menos de hora y media",
  "Para llorar un poco",
  "Algo para ver en pareja",
];

const REFINES = ["Más ligera", "Más reciente", "Menos conocida", "Otra cosa totalmente"];

const KINDS: Array<[PideKind, string]> = [
  ["all", "Películas y series"],
  ["MOVIE", "Películas"],
  ["SERIES", "Series"],
];

const THINKING = ["Leyendo lo que te gusta…", "Pensando en qué te falta ver…", "Revisando dónde se puede ver en México…"];

const FAILED = "No pude pensar en algo ahora. Intenta otra vez en un momento.";

const TIER_CLASS: Record<WhereTier, string> = { mine: "is-mine", stream: "is-stream", channel: "is-rent", rent: "is-rent", buy: "is-rent" };

type Asked = { text: string; titles: PideTitle[]; source: "claude" | "tmdb" };
type View = { name: "inicio" } | { name: "resultado" } | { name: "decidir"; key: string; from: "inicio" | "resultado" };

const asShelf = (title: PideTitle): ShelfTitle => ({
  catalogId: title.key,
  tmdbId: title.tmdbId,
  kind: title.kind,
  name: title.name,
  year: title.year,
  posterPath: title.posterPath,
  posterAmbient: null,
  runtimeMinutes: null,
  imdbRating: null,
  rtScore: null,
  platform: title.where.platform,
  affinity: null,
  reason: title.why,
});

const metaOf = (title: PideTitle) => [title.year, title.kind === "SERIES" ? "Serie" : "Película"].filter(Boolean).join(" · ");

const byRank = (titles: readonly PideTitle[]) => [...titles].sort((a, b) => a.rank - b.rank);

const Where = ({ title }: { title: PideTitle }) => (
  <span className={cn("pide-where", TIER_CLASS[title.where.tier])}>
    {title.where.label}
    {title.saved ? " · en tu Quiero ver" : ""}
  </span>
);

/**
 * One request to /api/para-ti/pide, read as NDJSON: `onTitle` for each checked title as it
 * arrives, `onDone` with the source. Resolves to an error message, or null when it went well.
 */
const streamPide = async (
  body: Record<string, unknown>,
  onTitle: (title: PideTitle) => void,
  onDone: (source: "claude" | "tmdb") => void,
): Promise<string | null> => {
  try {
    const response = await fetch("/api/para-ti/pide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      return response.status === 429 && data?.error ? data.error : FAILED;
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let failed: string | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const raw of lines) {
        if (!raw.trim()) continue;
        const line = JSON.parse(raw) as PideLine;
        if (line.type === "title") onTitle(line.title);
        else if (line.type === "done") onDone(line.source);
        else failed = line.error;
      }
    }
    return failed;
  } catch {
    return FAILED;
  }
};

export const ParaTiPide = ({ noPlatforms, aiOn, hoy: initialHoy }: { noPlatforms: boolean; aiOn: boolean; hoy: PideTitle[] | null }) => {
  const [kind, setKind] = useState<PideKind>("all");
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Asked[]>([]);
  const [hoy, setHoy] = useState<PideTitle[]>(initialHoy ?? []);
  const [hoyPending, setHoyPending] = useState(!initialHoy);
  const [hoyError, setHoyError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: "inicio" });
  const top = useRef<HTMLDivElement>(null);
  const hoyStarted = useRef(false);

  const go = (next: View) => {
    setView(next);
    top.current?.scrollIntoView({ block: "start" });
  };

  // The first visit of the day: Claude makes today's picks (stored, so the next visit is instant).
  useEffect(() => {
    if (initialHoy || hoyStarted.current) return;
    hoyStarted.current = true;
    void streamPide(
      { text: "", kind: "all", hoy: true },
      (title) => setHoy((before) => byRank([...before, title])),
      () => undefined,
    ).then((failed) => {
      setHoyPending(false);
      if (failed) setHoyError(failed);
    });
  }, [initialHoy]);

  const current = turns.at(-1) ?? null;
  const visible = useCallback((list: readonly PideTitle[]) => frontFirst(list.filter((title) => !removed.has(title.key))), [removed]);
  const titles = useMemo(() => visible(current?.titles ?? []), [current, visible]);
  const hoyTitles = useMemo(() => visible(hoy), [hoy, visible]);
  const byKey = useMemo(() => new Map([...hoy, ...turns.flatMap((turn) => turn.titles)].map((title) => [title.key, title])), [hoy, turns]);

  const ask = async (words: string, refine: boolean) => {
    if (pending) return;
    setPending(true);
    setError(null);
    go({ name: "resultado" });
    const before = refine ? turns : [];
    const history = before.map((turn) => turn.text).filter(Boolean);
    const shown = [...before.flatMap((turn) => turn.titles), ...hoy].map((title) => `${title.name} (${title.year ?? "?"})`);
    setTurns([...before, { text: words, titles: [], source: "claude" }]);
    setText("");
    const update = (change: (turn: Asked) => Asked) => setTurns((all) => [...all.slice(0, -1), change(all.at(-1)!)]);
    const failed = await streamPide(
      { text: words, kind, history, shown },
      (title) => update((turn) => ({ ...turn, titles: byRank([...turn.titles, title]) })),
      (source) => update((turn) => ({ ...turn, source })),
    );
    setPending(false);
    if (failed) {
      setError(failed);
      if (!refine) {
        setTurns((all) => (all.at(-1)?.titles.length ? all : all.slice(0, -1)));
      }
    }
  };

  const host: DecisionHost = useMemo(
    () => ({
      remove: (key: string) => setRemoved((before) => new Set(before).add(key)),
      restore: (key: string) =>
        setRemoved((before) => {
          const next = new Set(before);
          next.delete(key);
          return next;
        }),
      log: () => undefined,
      positionOf: (key: string) => Math.max(titles.findIndex((title) => title.key === key), hoyTitles.findIndex((title) => title.key === key)) + 1,
    }),
    [titles, hoyTitles],
  );
  const decision = useDecision(host);

  const startOver = useCallback(() => {
    setTurns([]);
    setError(null);
    go({ name: "inicio" });
  }, []);

  let body;
  if (view.name === "decidir" && byKey.has(view.key)) {
    const back = view.from;
    body = <Decidir title={byKey.get(view.key)!} decision={decision} back={() => go({ name: back })} />;
  } else if (view.name === "resultado" && (pending || current)) {
    body = (
      <Resultado
        pending={pending}
        asked={current}
        titles={titles}
        error={error}
        choose={(key) => go({ name: "decidir", key, from: "resultado" })}
        refine={(words) => ask(words, true)}
        startOver={startOver}
        decision={decision}
      />
    );
  } else {
    body = (
      <div className="pide-inicio">
        <header className="avatar-room">
          <p className="para-ti-eyebrow">Para ti</p>
          <h1 className="sesion-title">Para ti hoy.</h1>
        </header>
        {noPlatforms ? (
          <p className="para-ti-notice" role="status">
            <Link href="/perfil" className={cn("font-medium text-paper underline decoration-white/30 underline-offset-4", focusRing)}>
              Elige tus plataformas
            </Link>{" "}
            y te digo primero lo que ya pagas.
          </p>
        ) : null}
        {hoyTitles.length > 0 ? (
          <Picks titles={hoyTitles} label="Más para hoy" memoryKey="pide:hoy" choose={(key) => go({ name: "decidir", key, from: "inicio" })} decision={decision} />
        ) : null}
        {hoyPending ? <Thinking more={hoyTitles.length > 0} /> : null}
        {!hoyPending && hoyTitles.length === 0 ? (
          <p className="para-ti-notice" role="status">
            {hoyError ?? "Hoy no encontré algo que puedas ver en México. Pídeme algo abajo."}
          </p>
        ) : null}

        <section className="pide-ask" aria-labelledby="pide-ask">
          <h2 id="pide-ask" className="pide-refine-title">
            ¿O se te antoja otra cosa?
          </h2>
          {!aiOn ? (
            <p className="para-ti-notice" role="status">
              Ahora mismo te propongo según lo que calificaste alto; lo que escribas no lo leo.
            </p>
          ) : null}
          <form
            className="sesion-typed"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void ask(text, false);
            }}
          >
            <label htmlFor="pide-text" className="sr-only">
              Dime qué se te antoja
            </label>
            <input
              id="pide-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={300}
              placeholder="Algo de suspenso, una comedia rara, lo que sea…"
              autoComplete="off"
              className={cn("sesion-input", focusRing)}
            />
            <button type="submit" disabled={pending} className={cn("para-ti-cta", focusRing)}>
              {text.trim() ? "Pedir" : "Sorpréndeme"}
            </button>
            {error ? (
              <p className="sesion-error" role="alert">
                {error}
              </p>
            ) : null}
          </form>
          <div className="sesion-chips" role="group" aria-label="Ideas para pedir">
            {EXAMPLES.map((example) => (
              <button key={example} type="button" onClick={() => void ask(example, false)} className={cn("sesion-pill", focusRing)}>
                {example}
              </button>
            ))}
          </div>
          <div className="sesion-chips" role="group" aria-label="Qué quieres ver">
            {KINDS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className={cn("sesion-pill", focusRing)}>
                {label}
              </button>
            ))}
          </div>
        </section>
        <div className="sesion-row">
          <Link href="/perfil/gusto" className={cn("sesion-link", focusRing)}>
            Tu gusto
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div ref={top} className="sesion mx-auto w-full max-w-3xl scroll-mt-24" data-view={view.name}>
      {body}
    </div>
  );
};

const Thinking = ({ more = false }: { more?: boolean }) => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((at) => Math.min(at + 1, THINKING.length - 1)), 4000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="pide-thinking" role="status" aria-live="polite">
      <span className="pide-thinking-dot" aria-hidden="true" />
      {more ? "Buscando más…" : THINKING[step]}
    </div>
  );
};

/** Claude's pick in front, two beside it, the rest on the shelf (Para ti's only deep view). */
const Picks = ({
  titles,
  label,
  memoryKey,
  choose,
  decision,
}: {
  titles: PideTitle[];
  label: string;
  memoryKey: string;
  choose: (key: string) => void;
  decision: ReturnType<typeof useDecision>;
}) => {
  const [front, ...rest] = titles;
  if (!front) return null;
  const side = rest.slice(0, 2);
  const shelf = rest.slice(2);
  return (
    <>
      <button type="button" onClick={() => choose(front.key)} className={cn("sesion-hero", focusRing)} aria-label={`${front.name}. Decidir`}>
        <PosterImage name={front.name} posterPath={front.posterPath} className="sesion-hero-poster" sizes="120px" priority />
        <span className="sesion-hero-text">
          <span className="sesion-hero-name">{front.name}</span>
          <span className="sesion-meta">{metaOf(front)}</span>
          <Where title={front} />
          <span className="sesion-why">{front.why}</span>
        </span>
      </button>
      {side.length > 0 ? (
        <ol className="sesion-bets pide-side" aria-label="También">
          {side.map((title) => (
            <li key={title.key} className="sesion-bet">
              <button type="button" onClick={() => choose(title.key)} className={cn("sesion-bet-button", focusRing)} aria-label={`${title.name}. Decidir`}>
                <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-bet-poster" sizes="72px" tmdbSize="w185" />
                <span className="sesion-bet-text">
                  <span className="sesion-bet-name">{title.name}</span>
                  <span className="sesion-meta">{metaOf(title)}</span>
                  <Where title={title} />
                  <span className="sesion-why">{title.why}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {shelf.length > 0 ? (
        <ParaTiShelf
          titles={shelf.map(asShelf)}
          label={label}
          memoryKey={memoryKey}
          lean={1}
          renderCenter={(shelfTitle) => {
            const title = shelf.find((item) => item.key === shelfTitle.catalogId)!;
            return (
              <div className="para-ti-card" key={title.key} data-center-card={title.key}>
                <h2 className="para-ti-card-title">{title.name}</h2>
                <p className="para-ti-card-meta">
                  <span>{metaOf(title)}</span>
                  <Where title={title} />
                </p>
                <p className="para-ti-card-reason">{title.why}</p>
                <div className="para-ti-actions" role="group" aria-label={`Acciones para ${title.name}`}>
                  <button type="button" onClick={() => choose(title.key)} className={cn("para-ti-action is-primary", focusRing)}>
                    Elegir
                  </button>
                  <button type="button" disabled={decision.busy != null} onClick={() => decision.seen(asShelf(title))} className={cn("para-ti-action", focusRing)}>
                    Ya la vi
                  </button>
                  <button type="button" disabled={decision.busy != null} onClick={() => decision.dismiss(asShelf(title))} className={cn("para-ti-action is-quiet", focusRing)}>
                    No me interesa
                  </button>
                </div>
              </div>
            );
          }}
        />
      ) : null}
    </>
  );
};

const Resultado = ({
  pending,
  asked,
  titles,
  error,
  choose,
  refine,
  startOver,
  decision,
}: {
  pending: boolean;
  asked: Asked | null;
  titles: PideTitle[];
  error: string | null;
  choose: (key: string) => void;
  refine: (words: string) => void;
  startOver: () => void;
  decision: ReturnType<typeof useDecision>;
}) => {
  const [more, setMore] = useState("");
  const front = titles[0];
  return (
    <div className="pide-resultado">
      <div className="sesion-top avatar-room">
        <button type="button" onClick={startOver} className={cn("sesion-back", focusRing)}>
          <span aria-hidden="true">←</span> Para ti hoy
        </button>
      </div>
      {asked?.text ? <p className="pide-asked">«{asked.text}»</p> : null}
      {pending && !front ? (
        <>
          <h1 className="sesion-title">Déjame pensar.</h1>
          <Thinking />
        </>
      ) : !front ? (
        <div className="para-ti-empty" role="status">
          <p className="font-serif text-2xl text-paper">No encontré algo que puedas ver en México</p>
          <p className="mt-2 text-sm text-fog">Pídelo de otra forma o quita el tipo.</p>
        </div>
      ) : (
        <>
          <h1 className="sesion-title">Creo que es esta.</h1>
          <Picks titles={titles} label="Más ideas" memoryKey={`pide:${asked?.text ?? ""}`} choose={choose} decision={decision} />
          {pending ? <Thinking more /> : null}
          {asked?.source === "tmdb" ? <p className="para-ti-notice">Estas salen de lo que calificaste alto.</p> : null}
        </>
      )}
      {error ? (
        <p className="sesion-error" role="alert">
          {error}
        </p>
      ) : null}
      {!pending && front && asked?.source === "claude" ? (
        <section className="pide-refine" aria-labelledby="pide-refine">
          <h2 id="pide-refine" className="pide-refine-title">
            ¿Algo distinto?
          </h2>
          <div className="sesion-chips">
            {REFINES.map((words) => (
              <button key={words} type="button" onClick={() => refine(words)} className={cn("sesion-pill", focusRing)}>
                {words}
              </button>
            ))}
          </div>
          <form
            className="sesion-typed"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              if (more.trim().length < 2) return;
              refine(more);
              setMore("");
            }}
          >
            <label htmlFor="pide-more" className="sr-only">
              Dime qué cambiar
            </label>
            <input
              id="pide-more"
              value={more}
              onChange={(event) => setMore(event.target.value)}
              maxLength={300}
              placeholder="Más oscura, sin subtítulos, de los 90…"
              autoComplete="off"
              className={cn("sesion-input", focusRing)}
            />
            <button type="submit" disabled={more.trim().length < 2} className={cn("para-ti-cta", focusRing)}>
              Afinar
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
};

/** Each service's own id for the title (Wikidata via /api/titulos/enlaces), null while loading or when unknown. */
const useWatchIds = (title: PideTitle) => {
  const [ids, setIds] = useState<WatchIds | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/titulos/enlaces?kind=${title.kind}&tmdbId=${title.tmdbId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ids?: WatchIds } | null) => {
        if (live) setIds(data?.ids ?? {});
      })
      .catch(() => {
        if (live) setIds({});
      });
    return () => {
      live = false;
    };
  }, [title.kind, title.tmdbId]);
  return ids;
};

const Decidir = ({ title, decision, back }: { title: PideTitle; decision: ReturnType<typeof useDecision>; back: () => void }) => {
  const shelfTitle = asShelf(title);
  const ids = useWatchIds(title);
  const platform = title.where.tier === "mine" || title.where.tier === "stream" ? title.where.platform : null;
  // The title itself when its id is known, else the service's search (or its home, for Disney+).
  const href = platform ? platformOpenHref(platform, title.name, ids, title.kind) : null;
  return (
    <div className="sesion-decidir">
      <div className="sesion-top avatar-room">
        <button type="button" onClick={back} className={cn("sesion-back", focusRing)}>
          <span aria-hidden="true">←</span> Volver
        </button>
      </div>
      <p className="para-ti-eyebrow">Tu elección de hoy</p>
      <div className="sesion-big">
        <Link href={previewFichaHref(title.kind, title.tmdbId)} className={cn("block", focusRing)} aria-label={`Ficha de ${title.name}`}>
          <PosterImage name={title.name} posterPath={title.posterPath} className="sesion-big-poster" sizes="160px" priority />
        </Link>
        <div className="grid min-w-0 gap-1">
          <h1 className="sesion-big-name">{title.name}</h1>
          <span className="sesion-meta">{metaOf(title)}</span>
          <Where title={title} />
        </div>
      </div>
      <p className="sesion-why is-big">{title.why}</p>
      <div className="sesion-decide">
        {href && platform ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className={cn("para-ti-cta sesion-open", focusRing)} data-opens={ids && ids[platform as keyof WatchIds] ? "title" : "search"}>
            Abrir en {PLATFORM_SERVICE_LABEL[platform]}
          </a>
        ) : (
          <Link href={previewFichaHref(title.kind, title.tmdbId)} className={cn("para-ti-cta sesion-open", focusRing)}>
            {title.where.tier === "rent" || title.where.tier === "buy" ? "Dónde rentarla" : "Dónde verla"}
          </Link>
        )}
        <div className="sesion-decide-row">
          <button type="button" disabled={decision.busy != null} onClick={() => decision.tonight(shelfTitle, back)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Esta noche
          </button>
          <button type="button" disabled={decision.busy != null || title.saved} onClick={() => decision.save(shelfTitle, back)} className={cn("para-ti-cta is-ghost", focusRing)}>
            {title.saved ? "Guardada" : "Guardar"}
          </button>
          <button type="button" disabled={decision.busy != null} onClick={() => decision.seen(shelfTitle, back)} className={cn("para-ti-cta is-ghost", focusRing)}>
            Ya la vi
          </button>
        </div>
      </div>
      <div className="sesion-row">
        <button type="button" disabled={decision.busy != null} onClick={() => decision.dismiss(shelfTitle, back)} className={cn("sesion-link is-quiet", focusRing)}>
          No me interesa
        </button>
      </div>
    </div>
  );
};
