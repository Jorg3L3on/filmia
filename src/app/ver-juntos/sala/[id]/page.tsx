import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db, verJuntosRooms } from "@/db";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { salaStep } from "@/app/ver-juntos/sala/step";
import { SalaScreen } from "@/components/ver-juntos/SalaScreen";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { loadRoomLink, loadRoomProgress } from "@/lib/ver-juntos/rooms-store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu sala · Ver juntos", robots: { index: false, follow: false } } as const;

/** The origin the link is shared with, so «Copiar» puts a full address on the clipboard. */
const originOf = async () => {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
};

/**
 * FIL-I83-1/2 · one address per room; only its two people may open it. It leads to the step the room
 * is on: the room screen while there are cards to swipe, else the wait or the result.
 */
export default async function SalaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // FIL-I94-2 · a group room has one shared screen, open to people without an account too.
  const groupRoom = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, id), columns: { capacity: true } });
  if (groupRoom && groupRoom.capacity > 2) redirect(`/ver-juntos/espera?sala=${id}`);
  const voter = await resolveRoomVoter(id);
  if (!voter) notFound();
  const [status, progress] = await Promise.all([loadRoomStatus(id, voter), loadRoomProgress(id, voter)]);
  const step = salaStep(id, status ?? { state: "esperando-invitado", mine: 0, total: 0 });
  if (step.redirect) redirect(step.redirect);
  const joined = progress?.joined ?? false;
  const linkPath = voter === "host" && !joined ? await loadRoomLink(id) : null;
  const link = linkPath ? `${await originOf()}${linkPath}` : null;
  return <SalaScreen roomId={id} voter={voter} link={link} joined={joined} action={step.action} />;
}
