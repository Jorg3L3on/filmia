"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { logoutUser } from "@/app/actions/auth";
import { joinWithInvite } from "@/app/actions/list-sharing";
import { actionErrorMessage, answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { buttonClass, cardClass, focusRing } from "@/lib/ui";

const primary = buttonClass({ size: "lg", className: "w-full" });
const secondary = buttonClass({ variant: "secondary", size: "lg", className: "w-full" });
const panel = cn(cardClass, "w-full max-w-sm px-5 py-6");

type State = "idle" | "pending" | "unavailable" | "error";

/** «Solicitud enviada» (FIL-I41-16): after the request, and on every later visit to the link. */
export const JoinPendingCard = () => (
  <div className={cn(panel, "space-y-4")}>
    <div className="space-y-1">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#c3cad0]">En espera</p>
      <h2 className="font-serif text-xl text-paper">Solicitud enviada</h2>
      <p className="text-pretty text-sm text-[#c3cad0]">
        Aparece en Listas como pendiente. Cuando te acepten, la lista se abre ahí mismo.
      </p>
    </div>
    <Link href="/listas" className={primary}>
      Ir a Listas
    </Link>
  </div>
);

/**
 * Canvas 2·1–2·3: sign in (or create an account) and come back here, then
 * «Solicitar unirme»; once sent, «En espera» until the owner decides.
 */
export const JoinListActions = ({
  token,
  ownerFirstName,
  signedInAs,
  callbackPath,
  initiallyPending,
}: {
  token: string;
  ownerFirstName: string;
  listName: string;
  signedInAs: string | null;
  callbackPath: string;
  initiallyPending: boolean;
}) => {
  const router = useRouter();
  const [state, setState] = useState<State>(initiallyPending ? "pending" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const callback = encodeURIComponent(callbackPath);

  if (!signedInAs) {
    return (
      <div className="flex w-full max-w-sm flex-col gap-3">
        <Link href={`/login?callbackUrl=${callback}`} className={primary}>
          Inicia sesión para unirte
        </Link>
        <Link href={`/registro?callbackUrl=${callback}`} className={secondary}>
          Crear cuenta
        </Link>
        <p className="text-sm text-[#c3cad0]">Con correo o con Google.</p>
      </div>
    );
  }

  if (state === "pending") {
    return <JoinPendingCard />;
  }

  if (state === "unavailable") {
    return (
      <div className={cn(panel, "space-y-2")}>
        <h2 className="font-serif text-xl text-paper">Este enlace ya no sirve</h2>
        <p className="text-sm text-fog">Pídele un enlace nuevo a {ownerFirstName}.</p>
      </div>
    );
  }

  const request = () => {
    setMessage(null);
    startTransition(async () => {
      try {
        const outcome = await joinWithInvite(token);
        switch (outcome.status) {
          case "member":
          case "joined":
            router.replace(`/listas/${outcome.listId}`);
            return;
          case "requested":
          case "pending":
            setState("pending");
            return;
          case "rate_limited":
            setMessage(outcome.error);
            return;
          default:
            setState("unavailable");
        }
      } catch (error) {
        setMessage(actionErrorMessage(error, "No se pudo enviar. Inténtalo de nuevo."));
      }
    });
  };

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <button type="button" onClick={request} disabled={isPending} aria-busy={isPending || undefined} className={primary}>
        {isPending ? "Enviando…" : "Solicitar unirme"}
      </button>
      {message ? (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
      <p className="text-sm text-[#c3cad0]">
        Entras como <span className="text-paper">{signedInAs}</span> ·{" "}
        <button
          type="button"
          onClick={() => startTransition(() => answerOr(() => logoutUser(callbackPath), setMessage))}
          className={cn("vidrio-toque relative font-semibold text-paper underline underline-offset-4", focusRing)}
        >
          No soy yo
        </button>
      </p>
    </div>
  );
};
