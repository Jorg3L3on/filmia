"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { otraRondaGrupo } from "@/app/actions/ver-juntos-resultado";
import { answerOr } from "@/lib/action-answer";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

/** FIL-I94-3 · opens the next round of the group (or lets a late person into it). */
export function OtraRondaGrupoButton({ roomId, round, label }: { roomId: string; round: number; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        data-testid="vj-otra-ronda"
        className="min-h-11 rounded-full border px-4 py-3 text-sm font-medium disabled:opacity-60"
        onClick={() =>
          start(async () => {
            const res = await answerOr(() => otraRondaGrupo(roomId, round), () => ({ ok: false, started: false }));
            if (res.ok) router.push(`${VER_JUNTOS_PATH}/deslizar?sala=${roomId}`);
            else setFailed(true);
          })
        }
      >
        {label}
      </button>
      {failed ? (
        <p className="text-xs opacity-70" role="status">
          No pudimos abrir otra ronda. Vuelve a abrir tu enlace.
        </p>
      ) : null}
    </div>
  );
}
