import { SalaLinkActions } from "@/app/ver-juntos/sala/SalaLinkActions";
import type { GroupRoomView } from "@/lib/ver-juntos/group-store";

/**
 * FIL-I94-2 · the room of a group: a face per person with how many cards they have answered
 * («12 de 24»). Counts only, never what anyone answered. The host also sees the one link.
 */
export function GroupRoom({ view, link }: { view: GroupRoomView; link: string | null }) {
  return (
    <section className="flex flex-col gap-4" data-sala-grupo={view.roomId}>
      <h1 className="text-2xl font-semibold">Sala del grupo</h1>
      {link ? (
        <div className="flex flex-col gap-3 rounded-2xl border p-4" data-sala-enlace>
          <h2 className="text-sm font-semibold">Invita a tu grupo</h2>
          <p className="text-xs opacity-70">Un solo enlace para hasta {view.capacity} personas, con o sin cuenta. Caduca en 48 horas.</p>
          <p className="break-all rounded-xl border px-3 py-2 text-xs" data-sala-enlace-texto>{link}</p>
          <SalaLinkActions link={link} />
        </div>
      ) : null}
      <p className="text-sm" aria-live="polite" data-sala-cupo={view.full ? "llena" : "abierta"}>
        {view.faces.length} de {view.capacity} personas{view.full ? " · Sala llena" : ""}
      </p>
      <ul className="flex flex-col gap-2" aria-label="Quién está en la sala">
        {view.faces.map((f) => (
          <li key={f.id} className="flex items-center gap-3 rounded-2xl border p-3" data-cara={f.id}>
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
              {f.initial}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {f.name}
              {f.me ? " (tú)" : ""}
            </span>
            <span className="text-xs tabular-nums opacity-70" data-avance-persona>
              {f.answered} de {f.total}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[11px] opacity-60">Solo ves cuántas tarjetas lleva cada quien, nunca qué respondió.</p>
    </section>
  );
}
