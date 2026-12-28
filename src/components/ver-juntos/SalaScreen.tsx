import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { CloseRoom } from "@/components/ver-juntos/CloseRoom";
import { InvitePanel } from "@/components/ver-juntos/InvitePanel";
import { VER_JUNTOS_PATH, type Voter } from "@/lib/ver-juntos/core";

/**
 * FIL-I83-2 · the screen of one room (`/ver-juntos/sala/[id]`): while nobody joined, the host sees
 * the link with «Copiar» and «Compartir…»; both see whether the other person is in, and the button
 * to the step that comes next («Entrar a deslizar» without waiting for anyone).
 */
export function SalaScreen({
  roomId,
  voter,
  link,
  joined,
  partner,
  finished,
  action,
}: {
  roomId: string;
  voter: Voter;
  link: string | null;
  joined: boolean;
  /** First name of the other person, when they have an account. */
  partner: string | null;
  /** This person already answered every card. */
  finished: boolean;
  action: { label: string; href: string };
}) {
  const other = partner ?? "La otra persona";
  return (
    <div className="flex flex-col gap-5" data-sala-pantalla={roomId}>
      <PageHeader title="Tu sala" backHref={VER_JUNTOS_PATH} backLabel="Volver a Ver juntos" />
      <p className="flex items-center gap-2.5 text-base text-paper" data-sala-invitado={joined ? "entro" : "pendiente"} aria-live="polite">
        <span aria-hidden className={`inline-block size-2.5 shrink-0 rounded-full bg-white ${joined ? "" : "opacity-35"}`} />
        <span>
          {joined
            ? voter === "host"
              ? `${other} ya entró.`
              : `Estás en la sala con ${partner ?? "quien te invitó"}.`
            : `${other} aún no entra.${finished ? "" : " Puedes empezar a deslizar ya."}`}
        </span>
      </p>
      <Button href={action.href} size="lg" className="w-full" data-sala="entrar">
        {action.label}
      </Button>
      {link ? (
        <InvitePanel title="Invita a una persona" body="Mándale este enlace. Sirve para una sola persona y caduca en 48 horas." link={link} />
      ) : null}
      {voter === "host" ? <CloseRoom roomId={roomId} /> : null}
    </div>
  );
}
