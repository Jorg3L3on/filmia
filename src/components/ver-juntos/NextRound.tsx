"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { otraRonda } from "@/app/actions/ver-juntos";
import { otraRondaGrupo } from "@/app/actions/ver-juntos-resultado";
import { Button } from "@/components/Button";
import { answerOr } from "@/lib/action-answer";
import { NEXT_ROUND_SIZE, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

const NONE_LEFT = "No encontramos más títulos nuevos para esta sala. Pueden crear otra.";

/**
 * FIL-I68-6 / FIL-I94-3 · another round of new cards, for two or for a group; if none are left it says
 * so. The round goes in the address (FIL-141): it is a page the browser has never seen, so it cannot
 * answer with the cards of the round before.
 */
export function NextRound({ roomId, round, group }: { roomId: string; round: number; group: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const open = () => {
    setMessage(null);
    start(async () => {
      const failed = await answerOr<string | null>(
        async () => {
          if (group) return (await otraRondaGrupo(roomId, round)).ok ? null : NONE_LEFT;
          const res = await otraRonda(roomId);
          // Not started but further on: the other person pressed first and the cards are there.
          return res.ok && res.round > round ? null : NONE_LEFT;
        },
        (text) => text,
      );
      if (failed) setMessage(failed);
      else router.push(`${VER_JUNTOS_PATH}/deslizar?sala=${roomId}&ronda=${round + 1}`);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" className="w-full" pending={pending} pendingLabel="Preparando tarjetas…" onClick={open} data-testid="vj-otra-ronda">
        Otra ronda de {NEXT_ROUND_SIZE} tarjetas nuevas
      </Button>
      {message ? (
        <p className="text-sm text-paper" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
