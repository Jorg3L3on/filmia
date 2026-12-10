"use client";

import { useState, useTransition } from "react";
import { createRoomAction } from "@/app/actions/ver-juntos";

/** «Crear sala»: shows the one-use link once, with a copy button. */
export function CreateRoom() {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      setError(false);
      try {
        const made = await createRoomAction();
        setLink(`${window.location.origin}${made.path}`);
      } catch {
        setError(true);
      }
    });

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(true);
  };

  if (link) {
    return (
      <div className="flex flex-col gap-3" data-sala="enlace">
        <p className="text-sm opacity-70">Manda este enlace a una persona. Sirve una sola vez y caduca en 48 horas.</p>
        <input readOnly value={link} aria-label="Enlace de la sala" className="w-full rounded-xl border px-3 py-2 text-xs" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copy} className="rounded-full border px-4 py-3 text-sm">
          {copied ? "Enlace copiado" : "Copiar enlace"}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={create} disabled={pending} className="rounded-full border px-4 py-3 text-sm">
        {pending ? "Creando…" : "Crear sala"}
      </button>
      {error ? <p role="alert" className="text-sm">No pudimos crear la sala. Inténtalo de nuevo.</p> : null}
    </div>
  );
}
