"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  createGroupAction,
  deleteGroupAction,
  joinGroupAction,
  leaveGroupAction,
  regenerateGroupLinkAction,
  type GroupActionState,
} from "@/app/actions/quiniela";
import { ShareButton } from "@/components/share/ShareButton";
import { QUINIELA_GROUP_NAME_MAX } from "@/lib/quinielas/group-limits";
import { showToast } from "@/lib/toast";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";

const initial: GroupActionState = { error: null };

/** Without connection the call itself fails: it is an error to read here, not a broken page. The redirect after a save goes through. */
const orOffline = async (run: () => Promise<GroupActionState>, error: string): Promise<GroupActionState> => {
  try {
    return await run();
  } catch (thrown) {
    unstable_rethrow(thrown);
    return { error };
  }
};

/** A new group: optional name, then its page with its link. Behind a button when there are groups already. */
export const QuinielaGroupCreate = ({ ceremonyId, ownerFirstName, another }: { ceremonyId: string; ownerFirstName: string; another: boolean }) => {
  const [open, setOpen] = useState(!another);
  const [name, setName] = useState("");
  const [state, action, pending] = useActionState(
    (previous: GroupActionState, formData: FormData) =>
      orOffline(() => createGroupAction(previous, formData), "No se creó el grupo. Revisa tu conexión e inténtalo otra vez."),
    initial,
  );
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="ex-vidrio ex-boton ex-toca" data-quiniela-another>
        Crear otro grupo
      </button>
    );
  }
  return (
    <section aria-labelledby="nuevo-grupo" className={another ? "ex-tarjeta is-lisa qn-otro" : "ex-tarjeta"}>
      <form action={action} className="qn-cuerpo" data-quiniela-create>
        <h2 id="nuevo-grupo" className="ex-sf">
          {another ? "Otro grupo" : "Tu grupo"}
        </h2>
        <input type="hidden" name="ceremonyId" value={ceremonyId} />
        <label className="qn-campo">
          Nombre (opcional)
          <input
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={QUINIELA_GROUP_NAME_MAX}
            placeholder={`La quiniela de ${ownerFirstName}`}
            autoComplete="off"
            autoFocus={another}
          />
        </label>
        {state.error ? (
          <p role="alert" className="qn-error">
            {state.error}
          </p>
        ) : null}
        <div className="qn-botones">
          <button type="submit" disabled={pending} className="ex-cristal ex-boton ex-toca">
            {pending ? "Creando…" : "Crear grupo"}
          </button>
        </div>
      </form>
    </section>
  );
};

/** The owner's invite: share or copy the link; «Cambiar el enlace» retires the old one. */
export const QuinielaGroupInvite = ({
  groupId,
  path,
  groupName,
  ceremonyId,
  ceremonyTitle,
  withBallot,
}: {
  groupId: string;
  path: string;
  groupName: string;
  ceremonyId: string;
  /** «Quiniela del Óscar 2027». */
  ceremonyTitle: string;
  /** The owner voted: their ballot goes along as an image. Without votes, the link alone. */
  withBallot: boolean;
}) => {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      showToast({ title: TOAST_COPY.linkCopied, description: "Mándalo a quien quieras retar." });
    } catch {
      showActionError({ title: TOAST_COPY.couldNotCopyLink, description: new URL(path, window.location.origin).href });
    }
  };

  const regenerate = () =>
    startTransition(async () => {
      const next = await regenerateGroupLinkAction(groupId).catch(() => null);
      if (!next) {
        showActionError({ title: "No se pudo cambiar el enlace", description: "El de antes sigue sirviendo." });
        return;
      }
      setConfirming(false);
      showToast({ title: "Enlace nuevo", description: "El anterior ya no sirve." });
      router.refresh();
    });

  return (
    <div className="qn-confirma" data-quiniela-invite data-invite-link={path}>
      <div className="qn-botones">
        <ShareButton
          path={path}
          imagePath={withBallot ? `/extras/quinielas/${ceremonyId}/imagen` : null}
          fileName={`quiniela-${ceremonyId}.png`}
          title={groupName}
          text={`Te reto en Filmia: ${ceremonyTitle}, «${groupName}».`}
          className="ex-cristal ex-boton ex-toca"
        >
          Invitar
        </ShareButton>
        <button type="button" onClick={copy} className="ex-vidrio ex-boton ex-toca">
          Copiar enlace
        </button>
      </div>
      {confirming ? (
        <div className="qn-confirma" role="group" aria-label="Cambiar el enlace">
          <p className="qn-dice">El enlace de antes dejará de servir. Quien ya entró se queda.</p>
          <div className="qn-botones">
            <button type="button" onClick={regenerate} disabled={pending} className="ex-cristal ex-boton is-chico ex-toca">
              {pending ? "Cambiando…" : "Cambiar enlace"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="ex-vidrio ex-boton is-chico ex-toca">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="qn-callado">
          Cambiar el enlace
        </button>
      )}
    </div>
  );
};

/** «Salir del grupo» for members, «Borrar el grupo» for its owner; both ask once. */
export const QuinielaGroupLeave = ({ groupId, owner }: { groupId: string; owner: boolean }) => {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    startTransition(async () => {
      const result = await orOffline(
        () => (owner ? deleteGroupAction(groupId) : leaveGroupAction(groupId)),
        `${owner ? "El grupo no se borró" : "Sigues en el grupo"}. Revisa tu conexión e inténtalo otra vez.`,
      );
      setError(result.error);
    });
  const label = owner ? "Borrar el grupo" : "Salir del grupo";
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="qn-callado">
        {label}
      </button>
    );
  }
  return (
    <div className="qn-confirma" role="group" aria-label={label}>
      <p className="qn-dice">{owner ? "Se borra para todos y no se puede deshacer. Los votos de cada quien se quedan." : "Puedes volver a entrar con el enlace."}</p>
      {error ? (
        <p role="alert" className="qn-error">
          {error}
        </p>
      ) : null}
      <div className="qn-botones">
        <button type="button" onClick={run} disabled={pending} className="ex-cristal ex-boton is-chico ex-toca">
          {pending ? (owner ? "Borrando…" : "Saliendo…") : label}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          className="ex-vidrio ex-boton is-chico ex-toca"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
};

/** «Entrar al grupo» on the invite page. */
export const QuinielaGroupJoin = ({ token }: { token: string }) => {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {error ? (
        <p role="alert" className="qn-error">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await orOffline(() => joinGroupAction(token), "No entraste al grupo. Revisa tu conexión e inténtalo otra vez.");
            setError(result.error);
          })
        }
        className="ex-cristal ex-boton ex-toca"
      >
        {pending ? "Entrando…" : "Entrar al grupo"}
      </button>
      <Link href="/extras/quinielas" className="ex-vidrio ex-boton ex-toca">
        Ahora no
      </Link>
    </>
  );
};
