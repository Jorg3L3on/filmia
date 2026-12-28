"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { clearWinnerAction, setCloseAction, setWinnerAction } from "@/app/actions/quiniela-admin";
import { adminCard } from "@/components/admin/AdminFrame";
import { answerOr } from "@/lib/action-answer";
import type { QuinielaAdminResult } from "@/lib/quinielas/admin";
import { buttonClass, fieldClass } from "@/lib/ui";

type AdminAction = (previous: QuinielaAdminResult | null, formData: FormData) => Promise<QuinielaAdminResult>;
type Outcome = { result: QuinielaAdminResult; done: string } | null;

const ask = async (action: AdminAction, formData: FormData, done: string): Promise<Outcome> => ({
  result: await answerOr<QuinielaAdminResult>(() => action(null, formData), (error) => ({ ok: false, error })),
  done,
});

/** Sends the form without React's reset, which would put back the saved value when the save fails. */
const keepTyped = (send: (formData: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
  startTransition(() => send(formData));
};

const Status = ({ state }: { state: Outcome }) =>
  state === null ? null : state.result.ok ? (
    <p role="status" className="adm-nota" data-tono="bien">
      {state.done}
    </p>
  ) : (
    <p role="alert" className="vidrio-aviso">
      {state.result.error}
    </p>
  );

/** When the ballots close (the ceremony's start), Mexico City time. */
export const QuinielaCloseForm = ({ ceremonyId, value }: { ceremonyId: string; value: string }) => {
  const [state, action, pending] = useActionState((_: Outcome, formData: FormData) => ask(setCloseAction, formData, "Guardado."), null);
  return (
    <form action={action} onSubmit={keepTyped(action)} className={adminCard} data-admin-close>
      <input type="hidden" name="ceremonyId" value={ceremonyId} />
      <label className="adm-campo">
        Inicio de la ceremonia (hora de Ciudad de México)
        <input type="datetime-local" name="closesAt" defaultValue={value} required className={fieldClass} />
      </label>
      <button type="submit" disabled={pending} className={buttonClass({ pending, className: "self-start" })}>
        {pending ? "Guardando…" : value ? "Cambiar cierre" : "Abrir boletas"}
      </button>
      <Status state={state} />
    </form>
  );
};

type Nominee = { id: string; name: string; detail: string | null };

/** One category: pick the winner, save; «Quitar» if it went to the wrong category. One notice: the last thing done. */
export const QuinielaWinnerForm = ({
  ceremonyId,
  categoryId,
  label,
  nominees,
  winnerId,
  winnerLine,
}: {
  ceremonyId: string;
  categoryId: string;
  label: string;
  nominees: Nominee[];
  winnerId: string | null;
  winnerLine: string | null;
}) => {
  const [state, action, pending] = useActionState(
    (_: Outcome, formData: FormData) =>
      formData.get("intent") === "quitar" ? ask(clearWinnerAction, formData, "Quitada.") : ask(setWinnerAction, formData, "Guardada."),
    null,
  );
  return (
    <form action={action} onSubmit={keepTyped(action)} className={adminCard} data-admin-category={categoryId}>
      <input type="hidden" name="ceremonyId" value={ceremonyId} />
      <input type="hidden" name="categoryId" value={categoryId} />
      <label className="adm-campo">
        <span className="font-semibold text-paper">{label}</span>
        <select name="nomineeId" defaultValue={winnerId ?? ""} required className={fieldClass} key={winnerId ?? "none"}>
          <option value="" disabled>
            Elige a la ganadora
          </option>
          {nominees.map((nominee) => (
            <option key={nominee.id} value={nominee.id}>
              {nominee.detail ? `${nominee.name} · ${nominee.detail}` : nominee.name}
            </option>
          ))}
        </select>
      </label>
      <p className="adm-nota">{winnerLine ? <span data-admin-winner>{winnerLine}</span> : "Sin anunciar"}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" name="intent" value="guardar" disabled={pending} className={buttonClass({ pending })}>
          {winnerId ? "Corregir" : "Guardar"}
        </button>
        {winnerId ? (
          <button type="submit" name="intent" value="quitar" disabled={pending} className={buttonClass({ variant: "secondary", pending })}>
            Quitar
          </button>
        ) : null}
      </div>
      <Status state={state} />
    </form>
  );
};
