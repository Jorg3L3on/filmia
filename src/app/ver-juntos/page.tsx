import { PageHeader } from "@/components/PageHeader";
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
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Ver juntos"
        description="Invita con un enlace y deslicen sí o no hasta que coincidan."
        backHref="/"
        backLabel="Volver a Inicio"
      />
      <CreateRoom />
      <OpenRooms rooms={rooms} />
    </div>
  );
}
