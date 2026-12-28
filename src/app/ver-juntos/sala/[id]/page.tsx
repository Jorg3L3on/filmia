import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, verJuntosRooms } from "@/db";
import { salaStep } from "@/app/ver-juntos/sala/step";
import { RoomGone } from "@/components/ver-juntos/RoomGone";
import { SalaScreen } from "@/components/ver-juntos/SalaScreen";
import { getLiveSessionUser } from "@/lib/session";
import { isExpired, VER_JUNTOS_PATH, voterOf } from "@/lib/ver-juntos/core";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { requestOrigin } from "@/lib/ver-juntos/origin";
import { loadRoomLink, loadRoomProgress } from "@/lib/ver-juntos/rooms-store";
import { loadPartnerName, loadSeat } from "@/lib/ver-juntos/seat";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu sala · Ver juntos", robots: { index: false, follow: false } } as const;

/**
 * FIL-I83-1/2 · one address per room; only its two people may open it. It leads to the step the room
 * is on: the room screen while there are cards to swipe, else the wait or the result.
 */
export default async function SalaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const room = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, id) });
  if (!room) notFound();
  // FIL-I94-2 · a group room has one shared screen, open to people without an account too.
  if (room.capacity > 2) redirect(`${VER_JUNTOS_PATH}/espera?sala=${id}`);
  const seat = await loadSeat(id);
  if (!seat || seat.group) {
    // One of the two, in a room that ran out or was closed: say so. Anyone else learns nothing.
    const user = await getLiveSessionUser();
    if (isExpired(room.expiresAt, new Date()) && voterOf(room, { userId: user?.id ?? null, guestKey: null })) {
      return <RoomGone title="Tu sala" signedIn />;
    }
    notFound();
  }
  const { voter } = seat;
  const [status, progress, partner] = await Promise.all([loadRoomStatus(id, voter), loadRoomProgress(id, voter), loadPartnerName(id, voter)]);
  const step = salaStep(id, status ?? { state: "esperando-invitado", mine: 0, total: 0 });
  if (step.redirect) redirect(step.redirect);
  const joined = progress?.joined ?? false;
  const linkPath = voter === "host" && !joined ? await loadRoomLink(id) : null;
  const link = linkPath ? `${await requestOrigin()}${linkPath}` : null;
  const finished = status != null && status.total > 0 && status.mine >= status.total;
  return <SalaScreen roomId={id} voter={voter} link={link} joined={joined} partner={partner} finished={finished} action={step.action} />;
}
