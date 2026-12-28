import Link from "next/link";
import { cn } from "@/lib/cn";
import { groupLabel, roomScreenPath, roomStateLabel, type OpenRoom, type RoomState } from "@/lib/ver-juntos/core";
import { focusRing } from "@/lib/ui";

/** Full light when the room needs you, dim while it waits for someone else. */
const YOUR_TURN: Record<RoomState, boolean> = {
  "esperando-invitado": false,
  votando: true,
  "esperando-al-otro": false,
  resultado: true,
};

/**
 * FIL-I83-3 · «Tus salas»: the open rooms under «Crear sala», each with the step it is on.
 * Each row opens the room screen, which always leads to that step. Renders nothing without rooms.
 */
export function OpenRooms({ rooms }: { rooms: OpenRoom[] }) {
  if (rooms.length === 0) return null;
  return (
    <section aria-labelledby="tus-salas" className="flex flex-col gap-3" data-salas-abiertas>
      <h2 id="tus-salas" className="text-sm font-medium uppercase tracking-[0.18em] text-[#c3cad0]">
        Tus salas
      </h2>
      <ul className="vj-panel divide-y divide-white/10 overflow-hidden">
        {rooms.map((room) => (
          <li key={room.id}>
            <Link
              href={roomScreenPath(room.id)}
              className={cn(
                "flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-[var(--duration-hover)] hover:bg-white/10 active:bg-white/10 focus-visible:-outline-offset-2",
                focusRing,
              )}
              data-sala-abierta={room.state}
            >
              <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full bg-white", YOUR_TURN[room.state] ? "" : "opacity-35")} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-base font-semibold text-paper">
                  {room.group !== null ? groupLabel(room.group) : (room.partner ?? "Sin invitado aún")}
                </span>
                <span className="text-sm text-[#c3cad0]">
                  {roomStateLabel(room)}
                  {room.round > 1 ? ` · ronda ${room.round}` : ""}
                </span>
              </span>
              <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-white/70" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
