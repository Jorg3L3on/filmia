import Link from "next/link";
import { SalaLinkActions } from "@/app/ver-juntos/sala/SalaLinkActions";
import type { Voter } from "@/lib/ver-juntos/core";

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
  action,
}: {
  roomId: string;
  voter: Voter;
  link: string | null;
  joined: boolean;
  action: { label: string; href: string };
}) {
  return (
    <main className="flex flex-col gap-4" data-sala-pantalla={roomId}>
      <h1 className="text-2xl font-semibold">Tu sala</h1>
      {link ? (
        <section aria-labelledby="sala-enlace" className="flex flex-col gap-3 rounded-2xl border p-4" data-sala-enlace>
          <h2 id="sala-enlace" className="text-sm font-semibold">Invita a una persona</h2>
          <p className="text-xs opacity-70">Mándale este enlace. Sirve para una sola persona y caduca en 48 horas.</p>
          <p className="break-all rounded-xl border px-3 py-2 text-xs" data-sala-enlace-texto>
            {link}
          </p>
          <SalaLinkActions link={link} />
        </section>
      ) : null}
      <p className="flex items-center gap-2 text-sm" data-sala-invitado={joined ? "entro" : "pendiente"} aria-live="polite">
        <span aria-hidden className={`inline-block size-2 rounded-full ${joined ? "bg-emerald-500" : "bg-current opacity-40"}`} />
        {joined
          ? voter === "host"
            ? "La otra persona ya entró."
            : "Ya están los dos en la sala."
          : "La otra persona aún no entra. Puedes empezar a deslizar ya."}
      </p>
      <Link
        href={action.href}
        className="rounded-full bg-foreground px-4 py-3 text-center text-sm font-semibold text-background"
        data-sala="entrar"
      >
        {action.label}
      </Link>
    </main>
  );
}
