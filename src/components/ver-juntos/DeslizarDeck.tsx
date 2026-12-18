"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { undoVote, voteCard } from "@/app/actions/ver-juntos";
import { PosterImage } from "@/components/PosterImage";
import { NoticeBox } from "@/app/ver-juntos/deslizar/NoticeBox";
import { voteFailureNotice, type Notice } from "@/app/ver-juntos/deslizar/notices";
import { Progress } from "@/components/ver-juntos/Progress";
import { swipeVerdict, VER_JUNTOS_PATH, type RoomCard, type RoomProgress } from "@/lib/ver-juntos/core";

type Props = { roomId: string; cards: RoomCard[]; initialVoted: string[]; progress?: RoomProgress | null };

const isOnline = () => typeof navigator === "undefined" || navigator.onLine;

const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** FIL-I68-4 · the deck: swipe or tap Sí/No, undo the last answer; every answer is saved on the server. */
export function DeslizarDeck({ roomId, cards, initialVoted, progress = null }: Props) {
  const [voted, setVoted] = useState<string[]>(initialVoted);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<null | "yes" | "no">(null);
  const [error, setError] = useState<Notice | null>(null);
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();
  const drag = useRef<{ x: number; t: number; id: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const done = new Set(voted);
  const current = cards.find((c) => !done.has(c.id)) ?? null;
  const answered = voted.length;

  const answer = (yes: boolean) => {
    if (!current || leaving) return;
    const card = current;
    setError(null);
    const finish = () => {
      setVoted((v) => [...v, card.id]);
      setLeaving(null);
      setDx(0);
    };
    startTransition(async () => {
      let res: { ok: boolean };
      try {
        if (!isOnline()) throw new Error("offline");
        res = await voteCard(roomId, card.id, yes);
      } catch {
        setError(voteFailureNotice({ online: isOnline(), threw: true }));
        setDx(0);
        return;
      }
      if (!res.ok) {
        setError(voteFailureNotice({ online: isOnline(), threw: false }));
        setDx(0);
        return;
      }
      if (prefersReduced()) return finish();
      setLeaving(yes ? "yes" : "no");
      window.setTimeout(finish, 180);
    });
  };

  const undo = () => {
    if (leaving || answered === 0) return;
    setError(null);
    startTransition(async () => {
      try {
        if (!isOnline()) throw new Error("offline");
        const { cardId } = await undoVote(roomId);
        if (cardId) setVoted((v) => v.filter((id) => id !== cardId));
        else setError(voteFailureNotice({ online: isOnline(), threw: false }));
      } catch {
        setError(voteFailureNotice({ online: isOnline(), threw: true }));
      }
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!current || leaving) return;
    drag.current = { x: e.clientX, t: performance.now(), id: e.pointerId };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (drag.current && !prefersReduced()) setDx(e.clientX - drag.current.x);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    setDragging(false);
    if (!start) return;
    const delta = e.clientX - start.x;
    const velocity = delta / Math.max(1, performance.now() - start.t);
    const verdict = swipeVerdict(delta, cardRef.current?.offsetWidth ?? 0, velocity);
    if (verdict === null) setDx(0);
    else answer(verdict);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") answer(true);
    else if (e.key === "ArrowLeft") answer(false);
    else if ((e.key === "Backspace" || e.key === "z") && !e.metaKey) undo();
  };

  // At rest no inline style is rendered (same on server and client); motion only while dragging or leaving.
  const offset = leaving ? (leaving === "yes" ? 120 : -120) : dx;
  const style: React.CSSProperties =
    offset === 0 && !leaving
      ? { touchAction: "pan-y" }
      : {
          transform: `translateX(${offset}px) rotate(${offset / 20}deg)`,
          opacity: leaving ? 0 : 1,
          transition: dragging ? "none" : "transform 180ms ease, opacity 180ms ease",
          touchAction: "pan-y",
        };

  return (
    <section aria-label="Tarjetas para votar" className="flex flex-col gap-4" onKeyDown={onKeyDown}>
      {progress ? <Progress progress={{ ...progress, total: cards.length, mine: answered }} /> : null}
      <p className="text-xs opacity-70" aria-live="polite">
        Tarjeta {Math.min(answered + (current ? 1 : 0), cards.length)} de {cards.length}
      </p>
      {current ? (
        <div
          ref={cardRef}
          tabIndex={0}
          data-testid="vj-card"
          className="mx-auto w-full max-w-xs select-none overflow-hidden rounded-2xl border outline-offset-4"
          style={style}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            setDx(0);
          }}
        >
          <PosterImage name={current.title} posterPath={current.posterPath} tmdbSize="w342" sizes="(max-width: 480px) 80vw, 320px" priority />
          <div className="p-3">
            <p className="font-medium">{current.title}</p>
            <p className="text-xs opacity-70">{current.year ?? ""}</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border p-4 text-sm">
          <p>Ya votaste todas las tarjetas.</p>
          <Link href={`${VER_JUNTOS_PATH}/espera?sala=${roomId}`} className="rounded-full border px-4 py-3 text-center">
            Ver el resultado
          </Link>
        </div>
      )}
      {error ? <NoticeBox notice={error} /> : null}
      <div className="flex gap-3">
        <button type="button" onClick={() => answer(false)} disabled={!current} className="flex-1 rounded-full border px-4 py-3 text-sm">
          No
        </button>
        <button type="button" onClick={undo} disabled={answered === 0} className="rounded-full border px-4 py-3 text-sm" aria-label="Deshacer el último voto">
          Deshacer
        </button>
        <button type="button" onClick={() => answer(true)} disabled={!current} className="flex-1 rounded-full border px-4 py-3 text-sm">
          Sí
        </button>
      </div>
    </section>
  );
}
