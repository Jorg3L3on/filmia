"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { openPedido, pedidoListo, saveParaTiPrefs } from "@/app/actions/para-ti";
import { BackDisc } from "@/components/BackDisc";
import type { Platform } from "@/db/enums";
import { Filtros } from "@/components/para-ti/filas/Filtros";
import { Luz } from "@/components/para-ti/filas/Luz";
import { Atras } from "@/components/para-ti/filas/piezas";
import { ClockIcon, SendIcon } from "@/components/para-ti/icons";
import { asDecisionTitle, ParaTiCarta } from "@/components/para-ti/ParaTiCarta";
import { ParaTiComposer, type ComposerMode } from "@/components/para-ti/ParaTiComposer";
import { ParaTiDeck, type DeckSlide } from "@/components/para-ti/ParaTiDeck";
import { PedidoFila } from "@/components/para-ti/PedidoFila";
import { streamPide } from "@/components/para-ti/stream";
import { useDecision, type DecisionHost } from "@/components/para-ti/useDecision";
import { actionErrorMessage } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { latestOnly } from "@/lib/optimistic-saves";
import { cubiertasDe, type Antojo } from "@/lib/pide/antojos";
import { isFound, isMine, type PideTitle } from "@/lib/pide/engine";
import { foundFirst, isPedidoId, pedidoChipLabel, pedidoTrail } from "@/lib/pide/pedidos";
import { kindFitsPrefs, kindOfPrefs, scopeOfPrefs, type ParaTiPrefs } from "@/lib/pide/prefs";
import { PIDE_SHOWN_MAX, PIDE_TEXT_MAX } from "@/lib/pide/request";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { buttonClass, focusRing, glassIconClass } from "@/lib/ui";

/**
 * «Se me antoja»: the section of Para ti where the person asks Claude. It opens on one field and
 * what they asked before; an ask opens its deck (FIL-128), drawn like Inicio's: the card in the
 * middle carries its score and where it streams. Each thing asked is its own conversation, kept in
 * «Tus pedidos». Asking can also be a search: when the person describes a title they cannot name,
 * the one Claude recognises leads its deck, marked, whatever the switches say.
 */

/** Each tap sends both filters: only the last one has to land, and never before an older one. */
const savePrefs = latestOnly(saveParaTiPrefs);

const GHOST = "fantasma";
const END = "fin";

/** Past asks on the section; the rest are in «Tus pedidos». */
const RECIENTES = 6;
const IDEAS = ["Corta y de risa", "Un thriller", "Para ver con mi mamá", "Una joya que casi nadie conoce", "Para llorar un poco"];

const THINKING = ["Leyendo lo que te gusta…", "Pensando en qué te falta ver…", "Revisando dónde se puede ver en México…"];
const AMBIENT = /^\d{1,3} \d{1,3} \d{1,3}$/;

type Run = { mode: "front" | "back"; count: number };

type Thread = {
  id: string;
  /** The person's words in order. */
  steps: string[];
  /** In the deck's order. */
  titles: PideTitle[];
  loaded: boolean;
  /** Claude is answering: where the new cards go and how many came. */
  run: Run | null;
  error: string | null;
  /** «Ver las 5»: this conversation shows what is outside the person's platforms too. */
  showAll: boolean;
  /** Words sent that the server has not kept yet (the answer failed): a retry sends them again. */
  unsent: string | null;
};

type Props = {
  platforms: Platform[];
  aiOn: boolean;
  prefs: ParaTiPrefs;
  pedidos: Antojo[];
  open: { id: string; steps: string[]; titles: PideTitle[] } | null;
  card: string | null;
};

const thread = (id: string, change: Partial<Thread> = {}): Thread => ({ id, steps: [], titles: [], loaded: true, run: null, error: null, showAll: false, unsent: null, ...change });

const labelOf = (title: PideTitle) => `${title.name} (${title.year ?? "?"})`;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The small word on a card that is not on the person's platforms. */
const outsideLabel = (title: PideTitle, hasPlatforms: boolean) => {
  const { tier } = title.where;
  if (tier === "mine") return null;
  if (tier === "rent") return "Renta";
  if (tier === "buy") return "Compra";
  if (tier === "channel") return "Canal";
  if (tier === "none") return "No disponible";
  return hasPlatforms ? "Otro" : null;
};

/** What the card says of a title the person was looking for: sure when it is the only candidate of its ask. */
const foundLabel = (title: PideTitle, all: readonly PideTitle[]) => {
  if (!isFound(title)) return null;
  return all.filter((item) => isFound(item) && (item.step ?? 0) === (title.step ?? 0)).length > 1 ? "Puede ser esta" : "La que buscas";
};

const urlFor = (threadId: string | null, card: string | undefined) => {
  if (!threadId) return "/para-ti/antojo";
  const params = new URLSearchParams({ h: threadId });
  if (card && card !== GHOST && card !== END) params.set("c", card);
  return `/para-ti/antojo?${params}`;
};

export const SeMeAntoja = ({ platforms, aiOn, prefs: storedPrefs, pedidos: storedPedidos, open, card }: Props) => {
  const hasPlatforms = platforms.length > 0;
  const [threads, setThreads] = useState<Record<string, Thread>>(() => (open ? { [open.id]: thread(open.id, { steps: open.steps, titles: open.titles }) } : {}));
  /** The conversation on screen; null is the section itself: the field and what was asked before. */
  const [activeId, setActiveId] = useState<string | null>(open?.id ?? null);
  const [cards, setCards] = useState<Record<string, string>>(() => (card && open ? { [open.id]: card } : {}));
  const [prefs, setPrefs] = useState(storedPrefs);
  const [pedidos, setPedidos] = useState(storedPedidos);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [composer, setComposer] = useState<{ open: boolean; mode: ComposerMode }>({ open: false, mode: "nuevo" });
  const [thinking, setThinking] = useState(0);

  // What an answer that arrives later needs to read as it is then, not as it was when asked.
  const live = useRef({ threads, prefs, removed, hasPlatforms, cards });
  useEffect(() => {
    live.current = { threads, prefs, removed, hasPlatforms, cards };
  });
  /** The card each deck was brought to by an answer, not by the person: a better one may still take the middle. */
  const brought = useRef<Record<string, { key: string; found: boolean; rank: number } | undefined>>({});

  const patch = useCallback((id: string, change: (before: Thread) => Thread) => {
    setThreads((all) => (all[id] ? { ...all, [id]: change(all[id]) } : all));
  }, []);

  const upsertPedido = useCallback((pedido: Antojo) => {
    setPedidos((all) => [pedido, ...all.filter((item) => item.id !== pedido.id)]);
  }, []);

  /** In the deck right now, for this person's switches. */
  const fits = useCallback((title: PideTitle, of: Thread, now = live.current) => {
    if (now.removed.has(title.key)) return false;
    // What they asked to find is in the deck whatever its kind and wherever it streams.
    if (isFound(title)) return true;
    if (!kindFitsPrefs(title.kind, now.prefs)) return false;
    return !(now.prefs.mine && now.hasPlatforms && !of.showAll) || isMine(title);
  }, []);

  const run = useCallback(
    async (id: string, body: Record<string, unknown>, mode: Run["mode"], step: number) => {
      patch(id, (before) => ({ ...before, run: { mode, count: 0 }, error: null, showAll: false }));
      const center = (key: string) => {
        live.current.cards = { ...live.current.cards, [id]: key };
        setCards((all) => ({ ...all, [id]: key }));
      };
      center(GHOST);
      brought.current[id] = undefined;
      const failed = await streamPide(body, {
        onTitle: (title) => {
          const of = live.current.threads[id];
          patch(id, (before) => {
            if (!before.run || before.titles.some((item) => item.key === title.key)) return before;
            const stepped = { ...title, step };
            // This answer's cards sit together (in front, or at the end); the title they asked to find leads them.
            const count = before.run.count;
            const from = before.run.mode === "front" ? 0 : before.titles.length - count;
            const batch = foundFirst([...before.titles.slice(from, from + count), stepped]);
            const titles = [...before.titles.slice(0, from), ...batch, ...before.titles.slice(from + count)];
            return { ...before, titles, run: { ...before.run, count: count + 1 } };
          });
          // The first new card that came takes the middle from the empty one; after that the person drives.
          // The title they asked to find takes it from a card an answer put there, never from one they chose.
          const isNew = of != null && !of.titles.some((item) => item.key === title.key);
          if (!of || !isNew || !fits(title, { ...of, showAll: false })) return;
          const at = live.current.cards[id];
          const was = brought.current[id];
          const found = isFound(title);
          const better = found && was != null && at === was.key && (!was.found || title.rank < was.rank);
          if (at !== GHOST && !better) return;
          brought.current[id] = { key: title.key, found, rank: title.rank };
          center(title.key);
        },
        onDetails: (key, details) => patch(id, (before) => ({ ...before, titles: before.titles.map((item) => (item.key === key ? { ...item, ...details } : item)) })),
        onDone: (_source, pedido) => {
          if (!pedido) return;
          upsertPedido({ ...pedido, covers: cubiertasDe(live.current.threads[id]?.titles ?? []) });
          patch(id, (before) => ({ ...before, unsent: null }));
          void pedidoListo().catch(() => undefined);
        },
      });
      patch(id, (before) => ({ ...before, run: null, error: failed }));
    },
    [patch, upsertPedido, fits],
  );

  const asking = useCallback(
    (extra: Record<string, unknown> = {}) => ({
      kind: kindOfPrefs(live.current.prefs),
      scope: scopeOfPrefs(live.current.prefs, live.current.hasPlatforms),
      ...extra,
    }),
    [],
  );

  /** Another batch for a conversation, or the same ask again when its answer failed. */
  const more = useCallback(
    (id: string) => {
      const of = live.current.threads[id];
      if (!of || of.run) return;
      const last = of.steps[of.steps.length - 1] ?? "";
      const step = Math.max(0, of.steps.length - 1);
      if (of.unsent != null) {
        void run(id, asking({ text: of.unsent, pedido: id, history: of.steps.slice(0, -1), shown: of.titles.map(labelOf).slice(-PIDE_SHOWN_MAX) }), "front", step);
        return;
      }
      void run(id, asking({ text: last, pedido: id, more: true }), "back", step);
    },
    [run, asking],
  );

  const active = (activeId ? threads[activeId] : null) ?? thread(activeId ?? "", { loaded: false });
  const pending = activeId != null && (active.run != null || !active.loaded);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setThinking((index) => (index + 1) % THINKING.length), 2600);
    return () => window.clearInterval(timer);
  }, [pending]);

  const load = useCallback(
    async (id: string) => {
      setThreads((all) => (all[id] ? all : { ...all, [id]: thread(id, { loaded: false, steps: live.current.threads[id]?.steps ?? [] }) }));
      const found = await openPedido(id).catch(() => null);
      if (found?.ok) {
        setThreads((all) => ({ ...all, [id]: thread(id, { steps: found.steps, titles: found.titles }) }));
        return;
      }
      showActionError({ title: "No pudimos abrir ese pedido", description: found && !found.ok ? found.error : "Revisa tu conexión e intenta otra vez." });
      setThreads((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)));
      if (found && !found.ok) setPedidos((all) => all.filter((item) => item.id !== id));
      setActiveId((current) => (current === id ? null : current));
    },
    [],
  );

  const show = useCallback(
    (id: string | null, push = true, at?: string) => {
      setActiveId(id);
      if (id && at) setCards((all) => ({ ...all, [id]: at }));
      if (push) {
        window.history.pushState(null, "", urlFor(id, id ? (at ?? cards[id]) : undefined));
        window.scrollTo({ top: 0 });
      }
      if (id && !live.current.threads[id]) void load(id);
    },
    [cards, load],
  );

  // The address says which conversation and which card: a reload or a shared link lands on both.
  useEffect(() => {
    const url = urlFor(activeId, activeId ? cards[activeId] : undefined);
    // Only while this page is the one on screen: a link may already have moved the address on.
    if (window.location.pathname === "/para-ti/antojo" && `${window.location.pathname}${window.location.search}` !== url) window.history.replaceState(null, "", url);
  }, [activeId, cards]);

  useEffect(() => {
    const back = () => {
      if (window.location.pathname !== "/para-ti/antojo") return;
      const wanted = new URLSearchParams(window.location.search).get("h");
      show(isPedidoId(wanted) ? wanted : null, false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [show]);

  const ask = (text: string, mode: ComposerMode) => {
    setComposer((before) => ({ ...before, open: false }));
    if (mode === "afinar" && activeId && threads[activeId] && !threads[activeId].run) {
      const of = threads[activeId];
      const steps = [...of.steps, text];
      patch(activeId, (before) => ({ ...before, steps, unsent: text }));
      setPedidos((all) => all.map((item) => (item.id === activeId ? { ...item, steps } : item)));
      void run(activeId, asking({ text, pedido: activeId, history: of.steps, shown: of.titles.map(labelOf).slice(-PIDE_SHOWN_MAX) }), "front", steps.length - 1);
      return;
    }
    const id = crypto.randomUUID();
    setThreads((all) => ({ ...all, [id]: thread(id, { steps: [text], unsent: text }) }));
    upsertPedido({ id, steps: [text], count: 0, saved: 0, posters: [], covers: [], updatedAt: new Date().toISOString() });
    setActiveId(id);
    window.history.pushState(null, "", urlFor(id, undefined));
    window.scrollTo({ top: 0 });
    void run(id, asking({ text, pedido: id }), "front", 0);
  };

  const cambiar = (next: ParaTiPrefs) => {
    setPrefs(next);
    void savePrefs(next).catch((caught: unknown) => {
      setPrefs((current) => (current === next ? prefs : current));
      showActionError({ title: TOAST_COPY.couldNotSave, description: actionErrorMessage(caught) });
    });
  };

  const host: DecisionHost = useMemo(
    () => ({
      remove: (key) => setRemoved((before) => new Set(before).add(key)),
      restore: (key) =>
        setRemoved((before) => {
          const next = new Set(before);
          next.delete(key);
          return next;
        }),
    }),
    [],
  );
  const decision = useDecision(host);

  // ── The deck ──────────────────────────────────────────────────────────────────────────
  const filterMine = prefs.mine && hasPlatforms;
  const inKind = active.titles.filter((title) => !removed.has(title.key) && (isFound(title) || kindFitsPrefs(title.kind, prefs)));
  // What they asked to find counts as theirs here: «Mis plataformas» never sends it to the closing card.
  const stays = (title: PideTitle) => isFound(title) || isMine(title);
  const mine = inKind.filter(stays);
  const elsewhere = inKind.filter((title) => !stays(title));
  const hidden = filterMine && !active.showAll ? elsewhere : [];
  const visibleCount = inKind.length - hidden.length;

  const openComposer = (mode?: ComposerMode) => setComposer({ open: true, mode: mode ?? "afinar" });

  const slides: DeckSlide[] = [];
  const titleSlide = (title: PideTitle): DeckSlide => ({ id: title.key, type: "title", title, outside: outsideLabel(title, hasPlatforms), found: foundLabel(title, active.titles) });
  if (!active.loaded) slides.push({ id: GHOST, type: "ghost" });
  else if (filterMine && active.showAll && !active.run) {
    // «Ver las 5»: the ones outside come right after the person's own, where the closing card was.
    [...mine, ...elsewhere].forEach((title) => slides.push(titleSlide(title)));
  } else {
    active.titles.forEach((title, index) => {
      if (active.run?.mode === "front" && index === active.run.count) slides.push({ id: GHOST, type: "ghost" });
      if (fits(title, active, { threads, prefs, removed, hasPlatforms, cards })) slides.push(titleSlide(title));
    });
    if (active.run && !slides.some((slide) => slide.type === "ghost")) slides.push({ id: GHOST, type: "ghost" });
  }
  if (active.loaded && !active.run) {
    const rent = hidden.filter((title) => title.where.tier === "rent" || title.where.tier === "buy").length;
    const other = hidden.length - rent;
    slides.push({
      id: END,
      type: "panel",
      label: "Fin del mazo",
      node: (
        <Cierre
          error={active.error}
          hidden={hidden.length}
          breakdown={[rent > 0 ? `${rent} en renta` : null, other > 0 ? `${other} en ${other === 1 ? "otro servicio" : "otros servicios"}` : null].filter(Boolean).join(" · ")}
          shown={visibleCount}
          canAsk={aiOn}
          onShowAll={() => {
            const first = elsewhere[0]?.key;
            patch(active.id, (before) => ({ ...before, showAll: true }));
            if (first) setCards((all) => ({ ...all, [active.id]: first }));
          }}
          onMore={() => more(active.id)}
          onAsk={() => openComposer("nuevo")}
        />
      ),
    });
  }

  const centerId = cards[active.id] ?? slides[0]?.id ?? null;
  const center = slides.find((slide) => slide.id === centerId) ?? null;
  const centerTitle = center?.type === "title" ? center.title : null;
  const glow = centerTitle?.posterAmbient && AMBIENT.test(centerTitle.posterAmbient) ? centerTitle.posterAmbient : null;

  const mazo = activeId ?? "";
  const onActive = useCallback((id: string) => setCards((all) => (all[mazo] === id ? all : { ...all, [mazo]: id })), [mazo]);
  const onHold = useCallback((title: PideTitle) => decision.tonight(asDecisionTitle(title)), [decision]);

  const arrived = active.run?.count ?? 0;
  const switches = <Filtros platforms={platforms} prefs={prefs} onChange={cambiar} />;
  const reloj = (
    <Link href="/para-ti/antojo/pedidos" prefetch={false} className={cn("cine-disco press-scale", focusRing)} aria-label="Tus pedidos" data-para-ti="tus-pedidos">
      <ClockIcon />
    </Link>
  );

  if (!activeId) {
    return (
      <div className="fl" data-para-ti="antojo">
        <Luz color={null} />
        <div className="fl-arriba">
          <BackDisc href="/para-ti" label="Volver a Para ti" />
          {reloj}
        </div>
        <Preguntar aiOn={aiOn} onAsk={(text) => ask(text, "nuevo")}>
          {switches}
        </Preguntar>
        <div className="pt-3">
          {pedidos.filter((pedido) => pedido.covers.length > 0).slice(0, RECIENTES).map((pedido) => (
            <PedidoFila key={pedido.id} pedido={pedido} onOpen={(at) => show(pedido.id, true, at)} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="pt" style={glow ? ({ "--inicio-glow": glow } as CSSProperties) : undefined} data-para-ti="mazo" data-thread={activeId}>
      <div className="pt-light" aria-hidden="true" />
      <div className="pt-cabeza">
        <a
          href="/para-ti/antojo"
          className={cn(glassIconClass, "size-11 shrink-0")}
          aria-label="Volver a Se me antoja"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            show(null);
          }}
        >
          <Atras />
        </a>
        <h1 className="pt-cabeza-texto">«{pedidoTrail(active.steps.length > 0 ? active.steps : (pedidos.find((pedido) => pedido.id === activeId)?.steps ?? []))}»</h1>
        {reloj}
      </div>
      <div className="pt-mazo">
        <ParaTiDeck slides={slides} activeId={centerId} onActive={onActive} onHold={onHold} deckKey={activeId} />
        {pending ? (
          <p className="pt-estado" role="status" data-para-ti="estado">
            <span className="pt-estado-dot" aria-hidden="true" />
            {!active.loaded ? "Abriendo tu pedido…" : arrived > 0 ? `Revisando dónde verlas en México · ${plural(arrived, "lista", "listas")}` : THINKING[thinking]}
          </p>
        ) : null}
      </div>
      <div className="pt-bajo">
        {centerTitle ? (
          <ParaTiCarta title={centerTitle} decision={decision} found={foundLabel(centerTitle, active.titles)} />
        ) : (
          <div className="pt-carta is-vacia" data-para-ti="info">
            {active.loaded && (center?.type === "ghost" || pending) ? <p className="pt-pensando">Claude está armando tu mazo. Las cartas llegan una por una.</p> : null}
          </div>
        )}
        {aiOn ? (
          <ParaTiComposer
            open={composer.open}
            onOpen={openComposer}
            onClose={() => setComposer((before) => ({ ...before, open: false }))}
            refining={threads[activeId] ? pedidoChipLabel(active.steps, 18) : null}
            mode={composer.mode}
            onMode={(mode) => setComposer({ open: true, mode })}
            onAsk={ask}
            blocked={active.run ? "Claude sigue buscando…" : null}
            switches={switches}
          />
        ) : (
          <EnPausa />
        )}
      </div>
    </div>
  );
};

/** In the field's own place: while Claude is paused there is nothing to write in. */
const EnPausa = () => (
  <p className="pt-aviso" role="status" data-para-ti="en-pausa">
    Claude está en pausa y por ahora no recibe pedidos. Tus filas siguen en Para ti.
  </p>
);

/** The section's own field: one line to ask, or to describe a title they cannot name. */
const Preguntar = ({ aiOn, onAsk, children }: { aiOn: boolean; onAsk: (text: string) => void; children: ReactNode }) => {
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const words = text.trim();
  return (
    <div className="pt-6">
      <h1 className="fl-h1 is-antojo fl-lado">¿Qué se te antoja?</h1>
      {aiOn ? (
        <>
          <form
            className="fl-lado mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (words) onAsk(words);
            }}
            data-para-ti="pedir"
          >
            <div className="cine-vidrio fl-campo">
              <label htmlFor="antojo" className="sr-only">
                Tu antojo
              </label>
              <input ref={field} id="antojo" value={text} onChange={(event) => setText(event.target.value)} maxLength={PIDE_TEXT_MAX} placeholder="Un antojo, o la que no recuerdas…" autoComplete="off" enterKeyHint="send" />
              <button type="submit" className={cn("cine-disco press-scale", focusRing)} aria-label="Pedir" disabled={!words} data-para-ti="enviar">
                <SendIcon />
              </button>
            </div>
          </form>
          <div className="fl-plataformas" role="group" aria-label="Ideas">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                className={cn("cine-vidrio is-chico fl-chip", focusRing)}
                onClick={() => {
                  setText(idea);
                  field.current?.focus();
                }}
              >
                {idea}
              </button>
            ))}
          </div>
          <div className="mt-5">{children}</div>
        </>
      ) : (
        <div className="fl-lado mt-5 flex">
          <EnPausa />
        </div>
      )}
    </div>
  );
};

type CierreProps = {
  error: string | null;
  /** Kept out by «Mis plataformas». */
  hidden: number;
  breakdown: string;
  shown: number;
  /** Claude is working: asking for more, or for something else, makes sense. */
  canAsk: boolean;
  onShowAll: () => void;
  onMore: () => void;
  onAsk: () => void;
};

/** The deck's last card: what is left outside the person's platforms, or what to do next. */
const Cierre = ({ error, hidden, breakdown, shown, canAsk, onShowAll, onMore, onAsk }: CierreProps) => {
  const main = buttonClass({ className: "pt-panel-btn" });
  const other = buttonClass({ variant: "secondary", className: "pt-panel-btn" });
  if (error) {
    return (
      <>
        <p className="pt-panel-titulo">No salió</p>
        <p className="pt-panel-text">{error}</p>
        <span className="pt-panel-acciones">
          {canAsk ? (
            <button type="button" className={main} onClick={onMore} data-deck-focus data-para-ti="reintentar">
              Reintentar
            </button>
          ) : null}
          {canAsk ? (
            <button type="button" className={other} onClick={onAsk}>
              Pedir otra cosa
            </button>
          ) : null}
        </span>
      </>
    );
  }
  if (hidden > 0) {
    return (
      <>
        <p className="pt-panel-numero">{hidden}</p>
        <p className="pt-panel-text">{shown > 0 ? "más, fuera de tus plataformas" : hidden === 1 ? "fuera de tus plataformas" : "todas fuera de tus plataformas"}</p>
        {breakdown ? <p className="pt-panel-detalle">{breakdown}</p> : null}
        <span className="pt-panel-acciones">
          <button type="button" className={main} onClick={onShowAll} data-deck-focus data-para-ti="ver-fuera">
            {hidden === 1 ? "Verla" : `Ver las ${hidden}`}
          </button>
          {!canAsk ? null : shown > 0 ? (
            <button type="button" className={other} onClick={onMore} data-para-ti="mas-mias">
              Más de las mías
            </button>
          ) : (
            <button type="button" className={other} onClick={onAsk}>
              Pedir otra cosa
            </button>
          )}
        </span>
      </>
    );
  }
  return (
    <>
      <p className="pt-panel-titulo">{shown > 0 ? "Eso es todo por ahora" : "Nada por aquí"}</p>
      <p className="pt-panel-text">{canAsk ? (shown > 0 ? "¿Seguimos buscando?" : "Cambia lo que buscas arriba o pide otra cosa.") : shown > 0 ? "Cuando Claude vuelva, podrás pedirle más." : "Cambia lo que buscas arriba."}</p>
      <span className="pt-panel-acciones">
        {canAsk ? (
          <>
            <button type="button" className={main} onClick={onMore} data-deck-focus data-para-ti="otra-tanda">
              Otra tanda
            </button>
            <button type="button" className={other} onClick={onAsk} data-para-ti="pedir-otra">
              Pedir otra cosa
            </button>
          </>
        ) : null}
      </span>
    </>
  );
};
