"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createGroupRoomAction, createRoomAction } from "@/app/actions/ver-juntos";

/** «Crear sala»: makes the room and takes you to its screen (FIL-I83-2), where the link is. */
export function CreateRoom() {
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  const create = (group = false) =>
    start(async () => {
      setError(false);
      try {
        const made = await (group ? createGroupRoomAction() : createRoomAction());
        router.push(made.roomPath);
      } catch {
        setError(true);
      }
    });

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => create()} disabled={pending} className="rounded-full border px-4 py-3 text-sm" data-sala="crear">
        {pending ? "Creando…" : "Crear sala"}
      </button>
      <button type="button" onClick={() => create(true)} disabled={pending} className="rounded-full border px-4 py-3 text-sm" data-sala="crear-grupo">
        Sala para grupo (hasta 6)
      </button>
      {error ? <p role="alert" className="text-sm">No pudimos crear la sala. Inténtalo de nuevo.</p> : null}
    </div>
  );
}
