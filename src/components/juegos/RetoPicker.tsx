"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { makeMayorLink, sendMayorStreak, startDuel } from "@/app/actions/retos";
import { AvatarDe } from "@/components/juegos/monstruitos/Avatar";
import { MAYOR_TIMER_DEFAULT, MAYOR_TIMER_OPTIONS } from "@/lib/juegos/mayor/core";
import { cn } from "@/lib/cn";
import { DUELOS_PATH, RETO_MAX_OPEN_TO_SAME, retoPath, type RetoJuegoId } from "@/lib/juegos/retos/core";
import type { Retable } from "@/lib/juegos/retos/store";
import { dismissErrorToasts } from "@/lib/toast";
import { showActionError } from "@/lib/toast-alerts";
import { fieldClass, focusRing } from "@/lib/ui";

/**
 * «¿A quién?» (board Comp-3-reto): one person one already knows in Filmia, or a link (Mayor o menor with a
 * finished streak only). With a streak the reto goes out at once; a duel opens for the sender to
 * play first.
 */
export const RetoPicker = ({
  juego,
  people,
  partidaId,
  lens,
}: {
  juego: RetoJuegoId;
  people: Retable[];
  /** A finished free streak of Mayor o menor: sent as it is. */
  partidaId?: string | null;
  lens?: string | null;
}) => {
  const router = useRouter();
  const first = people.find((person) => !person.full) ?? null;
  const [selected, setSelected] = useState<string | null>(first?.userId ?? null);
  const [pending, setPending] = useState(false);
  // «Tiempo por jugada» of a fresh Mayor o menor reto; a streak already played goes out without one (FIL-I73-5).
  const [seconds, setSeconds] = useState<number>(MAYOR_TIMER_DEFAULT);
  const withTimer = juego === "mayor" && !partidaId;
  const [link, setLink] = useState<string | null>(null);
  const chosen = people.find((person) => person.userId === selected) ?? null;

  const [copied, setCopied] = useState<"si" | "no" | null>(null);
  const linkField = useRef<HTMLInputElement>(null);

  const send = async () => {
    if (!chosen || pending) return;
    setPending(true);
    try {
      const outcome = partidaId ? await sendMayorStreak(partidaId, chosen.userId) : await startDuel(juego, chosen.userId, { lens: lens ?? undefined, seconds: withTimer ? seconds : undefined });
      if (!outcome.ok) {
        showActionError({ title: "No se pudo retar", description: outcome.error });
        return;
      }
      dismissErrorToasts();
      router.push(retoPath(outcome.retoId));
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setPending(false);
    }
  };

  const makeLink = async () => {
    if (!partidaId || pending) return;
    setPending(true);
    try {
      const outcome = await makeMayorLink(partidaId);
      if (!outcome.ok) {
        showActionError({ title: "No se pudo crear el enlace", description: outcome.error });
        return;
      }
      dismissErrorToasts();
      const url = `${window.location.origin}${outcome.path}`;
      setLink(url);
      if (navigator.share) {
        await navigator.share({ title: "Te reto en Filmia", text: "¿Llegas más lejos que yo en Mayor o menor?", url }).catch(() => undefined);
      }
    } catch {
      showActionError({ title: "Sin conexión", description: "Revisa tu conexión y vuelve a intentarlo." });
    } finally {
      setPending(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("si");
    } catch {
      // The browser said no: the link stays selected, ready to copy by hand.
      linkField.current?.select();
      setCopied("no");
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5" data-retos="elegir">
      <h2 className="ex-sf ex-subtitulo">¿A quién?</h2>
      {people.length === 0 ? (
        <p className="ex-panel is-texto" data-retos="sin-nadie">
          {juego === "gustos"
            ? "Nadie de tu gente permite usar sus notas en juegos todavía. Cuando alguien lo encienda en su Perfil, aparecerá aquí."
            : juego === "mayor" && partidaId
              ? "Aquí aparece quien comparte una lista o un grupo de quiniela contigo, o con quien ya jugaste un duelo. A alguien más, mándale un enlace."
              : "Aquí aparece quien comparte una lista o un grupo de quiniela contigo, o con quien ya jugaste un duelo. Comparte una lista con alguien para poder retarle."}
        </p>
      ) : (
        <div role="radiogroup" aria-label="Persona a retar" className="ex-personas">
          {people.map((person) => {
            const on = person.userId === selected;
            return (
              <button
                key={person.userId}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={person.full}
                onClick={() => setSelected(person.userId)}
                className={cn("ex-panel", on && "ex-elegida", focusRing)}
              >
                <AvatarDe nombre={person.name} />
                <span className="ex-gente-texto">
                  <b>{person.name}</b>
                  <span>
                    {person.full
                      ? `Ya tiene ${RETO_MAX_OPEN_TO_SAME} retos tuyos por jugar`
                      : person.unsent > 0
                        ? person.unsent === 1
                          ? "Tienes un duelo a medias"
                          : `Tienes ${person.unsent} duelos a medias`
                        : person.line}
                  </span>
                </span>
                {on ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {withTimer && people.length > 0 ? (
        <section aria-labelledby="reto-tiempo" className="flex flex-col gap-2.5" data-retos="tiempo">
          <h2 id="reto-tiempo" className="ex-sf ex-subtitulo">
            Tiempo por jugada
          </h2>
          <div role="radiogroup" aria-label="Tiempo por jugada" className="ex-opciones">
            {MAYOR_TIMER_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={seconds === option}
                onClick={() => setSeconds(option)}
                className={cn("ex-vidrio ex-boton", seconds === option && "ex-elegida", focusRing)}
              >
                {option === 0 ? "Sin tiempo" : `${option} s`}
              </button>
            ))}
          </div>
          <p className="ex-nota">
            {seconds === 0 ? "Sin reloj: cada quien juega a su ritmo." : `Los dos tienen ${seconds} segundos en cada par. Si se acaba, la racha termina como un fallo.`}
          </p>
        </section>
      ) : null}

      {juego === "mayor" && partidaId ? (
        <div className="ex-panel is-texto" data-retos="enlace">
          {link ? (
            <div className="flex flex-col gap-3">
              <b className="font-semibold text-white">Tu enlace, por 48 horas</b>
              <input ref={linkField} readOnly value={link} onFocus={(event) => event.currentTarget.select()} className={fieldClass} aria-label="Enlace del reto" />
              <button type="button" onClick={copy} className={cn("ex-vidrio ex-boton", focusRing)}>
                {copied === "si" ? "Enlace copiado" : "Copiar enlace"}
              </button>
              <p role="status" className={copied === "no" ? "ex-aviso" : "sr-only"}>
                {copied === "no" ? "Tu navegador no dejó copiarlo. Ya está marcado: cópialo a mano." : copied === "si" ? "Enlace copiado" : ""}
              </p>
            </div>
          ) : (
            <button type="button" onClick={makeLink} disabled={pending} className={cn("flex w-full items-center gap-3 text-left", focusRing)}>
              <svg viewBox="0 0 24 24" width={24} height={24} className="ex-ic" aria-hidden="true">
                <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
              </svg>
              <span className="ex-gente-texto">
                <b className="text-white">Mandar un enlace</b>
                <span>Para quien todavía no tiene Filmia: juega sin cuenta.</span>
              </span>
            </button>
          )}
        </div>
      ) : null}

      {people.length > 0 ? (
        <div className="mt-auto flex flex-col gap-2.5 pt-2">
          <button type="button" onClick={send} disabled={!chosen || chosen.full || pending} className={cn("ex-cristal ex-boton is-libre w-full", focusRing)} data-retos="mandar">
            {pending ? (partidaId ? "Mandando…" : "Empezando…") : chosen ? (partidaId ? `Retar a ${chosen.name}` : `Jugar y retar a ${chosen.name}`) : "Elige a alguien"}
          </button>
          <p className="ex-nota text-center">Tiene 48 horas. Si no juega, el reto se borra sin castigo.</p>
        </div>
      ) : juego === "mayor" && partidaId ? null : (
        <Link href={juego === "gustos" ? DUELOS_PATH : "/listas"} className={cn("ex-cristal ex-boton is-libre w-full", focusRing)}>
          {juego === "gustos" ? "Ver otros duelos" : "Ir a tus listas"}
        </Link>
      )}
    </div>
  );
};
