"use client";

import { useState, useTransition } from "react";
import { joinGroupRoomAction, joinRoomAction } from "@/app/actions/ver-juntos";
import { Button } from "@/components/Button";
import { answerOr } from "@/lib/action-answer";
import { fieldClass } from "@/lib/ui";

/**
 * FIL-141 · «Empezar» (room for two) and «Entrar» (group): the action goes to the room by itself. If
 * the call never arrives the invitation stays, with the name still written, and says so.
 */
export function JoinRoom({ token, group, askName, nameMissing = false }: { token: string; group: boolean; askName: boolean; nameMissing?: boolean }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(nameMissing ? "Escribe tu nombre para entrar." : null);
  const [pending, start] = useTransition();

  const submit = () => {
    if (askName && !name.trim()) {
      setMessage("Escribe tu nombre para entrar.");
      return;
    }
    setMessage(null);
    start(async () => {
      const failed = await answerOr<string | null>(
        async () => {
          if (group) {
            const data = new FormData();
            data.set("nombre", name);
            await joinGroupRoomAction(token, data);
          } else {
            await joinRoomAction(token);
          }
          return null;
        },
        (text) => text,
      );
      if (failed) setMessage(failed);
    });
  };

  return (
    <form action={submit} noValidate className="flex flex-col gap-3">
      {askName ? (
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-paper">
          Tu nombre
          <input
            name="nombre"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={30}
            autoComplete="given-name"
            enterKeyHint="go"
            aria-invalid={message && !name.trim() ? true : undefined}
            aria-describedby={message ? "sala-aviso-entrar" : undefined}
            // 16 px always: Safari zooms into any field with smaller text and stays zoomed.
            className={`${fieldClass} min-h-[50px] font-normal sm:text-base`}
          />
        </label>
      ) : null}
      {message ? (
        <p id="sala-aviso-entrar" role="alert" className="text-sm text-paper">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" pending={pending} pendingLabel="Entrando…" data-sala={group ? "entrar-grupo" : "empezar"}>
        {group ? "Entrar" : "Empezar"}
      </Button>
    </form>
  );
}
