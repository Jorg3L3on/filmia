"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createGroupRoomAction, createRoomAction } from "@/app/actions/ver-juntos";
import { Button } from "@/components/Button";
import { answerOr } from "@/lib/action-answer";

type Kind = "dos" | "grupo";

/** «Crear sala»: makes the room and takes you to its screen (FIL-I83-2), where the link is. */
export function CreateRoom() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState<Kind | null>(null);
  const [pending, start] = useTransition();

  const create = (kind: Kind) => {
    setError(null);
    setMaking(kind);
    start(async () => {
      const made = await answerOr<{ roomPath: string } | { message: string }>(
        () => (kind === "grupo" ? createGroupRoomAction() : createRoomAction()),
        (message) => ({ message }),
      );
      if ("roomPath" in made) router.push(made.roomPath);
      else setError(made.message);
    });
  };
  const label = (kind: Kind, idle: string) => (pending && making === kind ? "Creando…" : idle);

  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" onClick={() => create("dos")} disabled={pending} data-sala="crear">
        {label("dos", "Crear sala para dos")}
      </Button>
      <Button size="lg" variant="secondary" onClick={() => create("grupo")} disabled={pending} data-sala="crear-grupo">
        {label("grupo", "Sala para grupo (hasta 6)")}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-paper">
          No pudimos crear la sala. {error}
        </p>
      ) : null}
    </div>
  );
}
