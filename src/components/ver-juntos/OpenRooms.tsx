import Link from "next/link";
import { ROOM_STATE_LABEL, roomScreenPath, type OpenRoom, type RoomState } from "@/lib/ver-juntos/core";

/** The dot beside each step: the rooms that need you stand out. */
const STATE_DOT: Record<RoomState, string> = {
  "esperando-invitado": "bg-white/40",
  votando: "bg-amber-400",
  "esperando-al-otro": "bg-sky-400",
  resultado: "bg-emerald-400",
};

/**
 * FIL-I83-3 · «Tus salas»: the open rooms under «Crear sala», each with the step it is on.
 * Each row opens the room screen, which always leads to that step. Renders nothing without rooms.
 */
export function OpenRooms({ rooms }: { rooms: OpenRoom[] }) {
  if (rooms.length === 0) return null;
  return (
    <section aria-labelledby="tus-salas" className="mt-4 flex flex-col gap-3" data-salas-abiertas>
      <h2 id="tus-salas" className="text-xs font-semibold uppercase tracking-wider opacity-60">
        Tus salas
      </h2>
      <ul className="flex flex-col gap-2">
        {rooms.map((room) => (
          <li key={room.id}>
            <Link
              href={roomScreenPath(room.id)}
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2"
              data-sala-abierta={room.state}
            >
              <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${STATE_DOT[room.state]}`} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{room.partner ?? "Sin invitado aún"}</span>
                <span className="text-xs opacity-70">
                  {ROOM_STATE_LABEL[room.state]}
                  {room.round > 1 ? ` · ronda ${room.round}` : ""}
                </span>
              </span>
              <span aria-hidden className="text-lg opacity-50">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
