"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { undoVote, voteCard } from "@/app/actions/ver-juntos";
import { NoticeBox } from "@/app/ver-juntos/deslizar/NoticeBox";
import { CARDS_CHANGED, voteFailureNotice, type Notice } from "@/app/ver-juntos/deslizar/notices";
import { Button } from "@/components/Button";
import { PosterImage } from "@/components/PosterImage";
import { cardsJustChanged, markRoomChanged, noteCardsChanged } from "@/components/ver-juntos/room-changed";
import { cn } from "@/lib/cn";
import { SWIPE_THRESHOLD, swipeVerdict, type RoomCard } from "@/lib/ver-juntos/core";
import { focusRing, glassIconClass } from "@/lib/ui";

type Props = {
  roomId: string;
  cards: RoomCard[];
  /** Cards already answered, from the first to the last. */
  initialVoted: string[];
  /** Where to go once every card is answered. */
  doneHref: string;
  doneLabel: string;
  /** The way back, at the left of the title. */
  back?: ReactNode;
  /** How far the others are: counts only. */
  others?: ReactNode;
  /** Something to say above the cards (a short deck). */
  notice?: ReactNode;
};

/** Same time as `--duration-enter`: the card leaves and only then the next one can be answered. */
const LEAVE_MS = 280;

const isOnline = () => typeof navigator === "undefined" || navigator.onLine;
const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * FIL-I68-4 · the deck: swipe or tap Sí/No, undo the last answer. FIL-141: the card leaves at once and
 * the vote is saved behind it; a vote that fails brings its card back and says so. The page gives this
 * component a `key` per deck, so new cards (another round, the other person came in) start clean.
 */
export function DeslizarDeck({ roomId, cards, initialVoted, doneHref, doneLabel, back, others, notice }: Props) {
  const router = useRouter();
  const [voted, setVoted] = useState<string[]>(initialVoted);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<{ id: string; yes: boolean } | null>(null);
  const [error, setError] = useState<Notice | null>(() => (cardsJustChanged() ? CARDS_CHANGED : null));
  const [dragging, setDragging] = useState(false);
  /** Answers still on their way: the result waits for them. */
  const [saving, setSaving] = useState(0);
  const drag = useRef<{ x: number; t: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /** One tap per card: closed from the tap until the next card is in place. */
  const locked = useRef(false);
  const timer = useRef<number | null>(null);
  /** Cards whose vote failed while they were still leaving: they must not count as answered. */
  const failed = useRef(new Set<string>());

  useEffect(() => noteCardsChanged(false), []);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const done = new Set(voted);
  const left = cards.filter((card) => !done.has(card.id));
  const current = left[0] ?? null;
  const next = left[1] ?? null;
  const answered = cards.length - left.length;

  const bringBack = (cardId: string) => {
    failed.current.add(cardId);
    setVoted((ids) => ids.filter((id) => id !== cardId));
  };

  const save = async ({ id: cardId, catalogId }: RoomCard, yes: boolean) => {
    setSaving((n) => n + 1);
    try {
      const answer = await voteCard(roomId, cardId, yes, catalogId);
      markRoomChanged();
      if (!answer.ok) {
        // The cards changed or the room closed: ask for what there is now instead of insisting.
        bringBack(cardId);
        if (answer.reason === "tarjeta") {
          noteCardsChanged(true);
          setError(CARDS_CHANGED);
        }
        router.refresh();
      } else if (answer.moved) router.refresh();
    } catch {
      bringBack(cardId);
      setError(voteFailureNotice({ online: isOnline(), threw: true }));
    } finally {
      setSaving((n) => n - 1);
    }
  };

  const answer = (yes: boolean) => {
    if (!current || locked.current) return;
    if (!isOnline()) {
      setDx(0);
      setError(voteFailureNotice({ online: false, threw: true }));
      return;
    }
    const { id } = current;
    locked.current = true;
    setError(null);
    failed.current.delete(id);
    void save(current, yes);
    const advance = () => {
      if (!failed.current.has(id)) setVoted((ids) => (ids.includes(id) ? ids : [...ids, id]));
      setLeaving(null);
      setDx(0);
    };
    if (prefersReduced()) advance();
    else setLeaving({ id, yes });
    timer.current = window.setTimeout(() => {
      if (!prefersReduced()) advance();
      locked.current = false;
    }, LEAVE_MS);
  };

  const undo = async () => {
    const last = voted.at(-1);
    if (!last || locked.current) return;
    if (!isOnline()) {
      setError(voteFailureNotice({ online: false, threw: true }));
      return;
    }
    setError(null);
    bringBack(last);
    setSaving((n) => n + 1);
    try {
      const { cardId } = await undoVote(roomId, last);
      markRoomChanged();
      if (!cardId) router.refresh();
    } catch {
      setVoted((ids) => (ids.includes(last) ? ids : [...ids, last]));
      setError({
        kind: "sin-conexion",
        title: "No se pudo deshacer",
        body: "Tu respuesta anterior sigue guardada. Revisa tu conexión e inténtalo otra vez.",
      });
    } finally {
      setSaving((n) => n - 1);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!current || locked.current || e.button !== 0) return;
    drag.current = { x: e.clientX, t: e.timeStamp };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (drag.current) setDx(e.clientX - drag.current.x);
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    setDragging(false);
    if (!start) return;
    const delta = e.clientX - start.x;
    const velocity = delta / Math.max(1, e.timeStamp - start.t);
    const verdict = swipeVerdict(delta, cardRef.current?.offsetWidth ?? 0, velocity);
    if (verdict === null) setDx(0);
    else answer(verdict);
  };
  const onPointerCancel = () => {
    drag.current = null;
    setDragging(false);
    setDx(0);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.key === "ArrowRight") answer(true);
    else if (e.key === "ArrowLeft") answer(false);
    else if ((e.key === "Backspace" || e.key === "z") && !e.metaKey) void undo();
  };

  // Leaving goes past the edge on the side it was sent to, always further than the finger took it.
  const transform = leaving ? `translateX(${leaving.yes ? 160 : -160}%) rotate(${leaving.yes ? 14 : -14}deg)` : `translateX(${dx}px) rotate(${dx / 20}deg)`;
  const style: CSSProperties | undefined = leaving || dx !== 0 ? { transform, opacity: leaving ? 0 : 1 } : undefined;
  const side = leaving ? (leaving.yes ? 1 : -1) : Math.sign(dx);
  const markStyle: CSSProperties = { opacity: leaving ? 1 : `clamp(0, calc(${Math.abs(dx)} / ${SWIPE_THRESHOLD * 260}), 1)` };

  const face = (card: RoomCard, front: boolean) => (
    <>
      <PosterImage name={card.title} posterPath={card.posterPath} ratio="fill" tmdbSize="w500" sizes="(max-width: 640px) 80vw, 368px" priority={front} />
      <div className="vj-pie">
        <p className="line-clamp-2 font-serif text-xl leading-tight">{card.title}</p>
        {card.year ? <p className="mt-0.5 text-sm text-white/80">{card.year}</p> : null}
      </div>
    </>
  );

  return (
    <section aria-label="Tarjetas para votar" className="vj-mesa" onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {back}
        <h1 className="flex-1 font-serif text-2xl leading-tight text-paper">Deslizar</h1>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-paper" aria-live="polite" data-testid="vj-cuenta">
          <span className="sr-only">Tarjeta </span>
          {Math.min(answered + (current ? 1 : 0), cards.length)} de {cards.length}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <div
          role="progressbar"
          aria-label="Tu avance"
          aria-valuemin={0}
          aria-valuemax={cards.length}
          aria-valuenow={answered}
          className="vj-riel"
          data-avance="mio"
        >
          <span style={{ width: `${cards.length ? (answered / cards.length) * 100 : 0}%` }} />
        </div>
        {others}
      </div>
      {notice}
      {current ? (
        <div className="vj-hueco">
          <div className="vj-mazo">
            {next ? (
              <div key={next.id} aria-hidden="true" className="vj-carta is-detras" style={leaving ? { transform: "none", opacity: 1 } : undefined}>
                {face(next, false)}
              </div>
            ) : null}
            <div
              key={current.id}
              ref={cardRef}
              role="group"
              aria-label={`${current.title}${current.year ? `, ${current.year}` : ""}. Flecha derecha para Sí, izquierda para No.`}
              tabIndex={0}
              data-testid="vj-card"
              className={cn("vj-carta outline-offset-4", focusRing, dragging && "is-arrastre", leaving && "is-saliendo")}
              style={style}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
            >
              {side !== 0 ? (
                <span aria-hidden="true" className={cn("vj-marca", side > 0 ? "left-4" : "right-4")} style={markStyle} data-testid="vj-marca">
                  {side > 0 ? "Sí" : "No"}
                </span>
              ) : null}
              {face(current, true)}
            </div>
          </div>
        </div>
      ) : (
        <div className="vj-panel flex flex-col gap-4 p-5">
          <p className="text-base text-paper">Ya respondiste todas las tarjetas.</p>
          {saving > 0 ? (
            <Button pending size="lg">
              Guardando…
            </Button>
          ) : (
            <Button href={doneHref} size="lg">
              {doneLabel}
            </Button>
          )}
        </div>
      )}
      {error ? <NoticeBox notice={error} /> : null}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        {current ? (
          <Button variant="secondary" size="lg" onClick={() => answer(false)}>
            No
          </Button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void undo()}
          disabled={answered === 0}
          className={cn(glassIconClass, "size-[50px] disabled:opacity-40")}
          aria-label="Deshacer la última respuesta"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </svg>
        </button>
        {current ? (
          <Button size="lg" onClick={() => answer(true)}>
            Sí
          </Button>
        ) : (
          <span />
        )}
      </div>
    </section>
  );
}
