import { Button } from "@/components/Button";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { InvitePanel } from "@/components/ver-juntos/InvitePanel";
import type { GroupRoomView } from "@/lib/ver-juntos/group-store";
import { groupStep } from "@/lib/ver-juntos/group";

/**
 * FIL-I94-2 · the room of a group: a face per person with how many cards they have answered
 * («12 de 24»). Counts only, never what anyone answered. The host also sees the one link.
 * FIL-141: the button to each person's next step.
 */
export function GroupRoom({ view, link }: { view: GroupRoomView; link: string | null }) {
  const step = groupStep(view.roomId, view.faces);
  return (
    <section className="flex flex-col gap-4" data-sala-grupo={view.roomId}>
      {step.note ? <p className="text-base text-paper">{step.note}</p> : null}
      {step.action ? (
        <Button href={step.action.href} size="lg" className="w-full" data-sala="entrar">
          {step.action.label}
        </Button>
      ) : null}
      {link && !view.full ? (
        <InvitePanel
          title="Invita a tu grupo"
          body={`Un solo enlace para hasta ${view.capacity} personas, con o sin cuenta. Caduca en 48 horas.`}
          link={link}
        />
      ) : null}
      <div className="vj-panel p-4">
        <p className="text-sm font-semibold text-paper" aria-live="polite" data-sala-cupo={view.full ? "llena" : "abierta"}>
          {view.faces.length} de {view.capacity} personas{view.full ? " · Sala llena" : ""}
        </p>
        <ul className="mt-2 divide-y divide-white/10" aria-label="Quién está en la sala">
          {view.faces.map((f) => (
            <li key={f.id} className="flex min-h-14 items-center gap-3 py-2" data-cara={f.id}>
              <PersonAvatar person={{ id: f.id, name: f.name }} size={36} />
              <span className="min-w-0 flex-1 truncate text-base text-paper">
                {f.name}
                {f.me ? " (tú)" : ""}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-[#c3cad0]" data-avance-persona>
                {f.total > 0 && f.answered >= f.total ? "Terminó" : `${f.answered} de ${f.total}`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-[#c3cad0]">Solo ves cuántas tarjetas lleva cada quien, nunca qué respondió.</p>
      </div>
    </section>
  );
}
