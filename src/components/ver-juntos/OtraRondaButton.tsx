"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { otraRonda } from "@/app/actions/ver-juntos";
import { answerOr } from "@/lib/action-answer";
import { NEXT_ROUND_SIZE, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

/** FIL-I68-6 · opens another round of new cards; if none are left it says so instead of an empty deck. */
export function OtraRondaButton({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [empty, setEmpty] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        data-testid="vj-otra-ronda"
        className="min-h-11 rounded-full border px-4 py-3 text-sm font-medium disabled:opacity-60"
        onClick={() =>
          start(async () => {
            const res = await answerOr(() => otraRonda(roomId), () => ({ ok: false, started: false }));
            // `started` is false when the other person pressed first: the deck is there all the same.
            if (res.ok) router.push(`${VER_JUNTOS_PATH}/deslizar?sala=${roomId}`);
            else setEmpty(true);
          })
        }
      >
        Otra ronda de {NEXT_ROUND_SIZE} tarjetas nuevas
      </button>
      {empty ? (
        <p className="text-xs opacity-70" role="status">
          No pudimos abrir otra ronda. Vuelve a abrir tu enlace.
        </p>
      ) : null}
    </div>
  );
}
