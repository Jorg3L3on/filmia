import { CreateRoom } from "@/components/ver-juntos/CreateRoom";
import { OpenRooms } from "@/components/ver-juntos/OpenRooms";
import { requireUserId } from "@/lib/session";
import { loadOpenRooms } from "@/lib/ver-juntos/rooms-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ver juntos" } as const;

/** Create a room and get its one-use link (FIL-I68-2); below, your open rooms (FIL-IDEA46). */
export default async function VerJuntosPage() {
  const rooms = await loadOpenRooms(await requireUserId());
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Ver juntos</h1>
      <p className="text-sm opacity-70">Invita a alguien con un enlace y desliza sí o no hasta que coincidan.</p>
      <CreateRoom />
      <OpenRooms rooms={rooms} />
    </main>
  );
}
