import Link from "next/link";
import { ROOM_STATE_LABEL, roomScreenPath, type OpenRoom } from "@/lib/ver-juntos/core";

/**
 * FIL-IDEA46 · «Tus salas»: the open rooms under «Crear sala», each with the step it is on.
 * Skeleton: a plain list; step 3 gives it its design. Renders nothing without rooms.
 */
export function SalasAbiertas({ rooms }: { rooms: OpenRoom[] }) {
  if (rooms.length === 0) return null;
  return (
    <section aria-labelledby="tus-salas" className="flex flex-col gap-2" data-salas-abiertas>
      <h2 id="tus-salas" className="text-sm font-semibold">Tus salas</h2>
      <ul className="flex flex-col gap-2">
        {rooms.map((room) => (
          <li key={room.id}>
            <Link href={roomScreenPath(room.id)} className="flex justify-between rounded-2xl border px-4 py-3 text-sm">
              <span>{room.partner ?? "Sin invitado aún"}</span>
              <span className="opacity-70">{ROOM_STATE_LABEL[room.state]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
