"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";

export type ConsentFormProps = {
  /** The authorization request as it came, re-validated by the server on POST. */
  request: Record<string, string>;
  clientName: string;
};

/**
 * Permitir / Cancelar for an MCP client. Posts JSON to /api/oauth/consent and navigates to the
 * `redirect_to` it answers: a form POST could not redirect off-site under `form-action 'self'`.
 * «Permitir cambios» starts unchecked; the server grants write only when it arrives true.
 */
export const ConsentForm = ({ request, clientName }: ConsentFormProps) => {
  const [allowWrite, setAllowWrite] = useState(false);
  const [pending, setPending] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (decision: "allow" | "deny") => {
    setPending(decision);
    setError(null);
    try {
      const response = await fetch("/api/oauth/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...request, decision, allow_write: decision === "allow" && allowWrite }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        redirect_to?: string;
      };
      if (!response.ok || !payload.redirect_to) {
        setError("No se pudo conectar. Vuelve a la app e inténtalo desde ahí.");
        setPending(null);
        return;
      }
      window.location.assign(payload.redirect_to);
    } catch {
      setError("No hay conexión. Inténtalo otra vez.");
      setPending(null);
    }
  };

  return (
    <div className="space-y-5">
      <label
        className={cn(
          "vidrio flex cursor-pointer items-start gap-3 rounded-2xl p-4",
          "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white",
        )}
      >
        <input
          type="checkbox"
          name="allow_write"
          checked={allowWrite}
          onChange={(event) => setAllowWrite(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-white/40 bg-white/10 p-0.5 transition-colors duration-[var(--duration-tab)] peer-checked:bg-white/90 [&>span]:bg-white peer-checked:[&>span]:translate-x-5 peer-checked:[&>span]:bg-[#14181d]"
        >
          <span className="size-5 rounded-full transition-[transform,background-color] duration-[var(--duration-tab)] ease-[var(--ease-out)] motion-reduce:transition-none" />
        </span>
        <span className="space-y-1">
          <span className="block text-[15px] font-medium text-paper">Permitir cambios</span>
          <span className="block text-sm leading-snug text-fog">
            Agregar a pendientes, marcar vistas, calificar y armar tus listas. Nunca borra títulos ni
            tu diario.
          </span>
        </span>
      </label>

      {error ? (
        <p role="alert" className="vidrio-aviso">
          {error}
        </p>
      ) : null}

      <div className="space-y-2">
        <Button
          size="lg"
          className="w-full"
          pending={pending === "allow"}
          pendingLabel="Conectando…"
          disabled={pending !== null}
          onClick={() => void submit("allow")}
        >
          Permitir a {clientName}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="w-full"
          pending={pending === "deny"}
          pendingLabel="Cancelando…"
          disabled={pending !== null}
          onClick={() => void submit("deny")}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
};
