import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { Progress } from "@/components/ver-juntos/Progress";
import { cookies, headers } from "next/headers";
import { db, verJuntosRooms } from "@/db";
import { eq } from "drizzle-orm";
import { GroupRoom } from "@/components/ver-juntos/GroupRoom";
import { getLiveSessionUser } from "@/lib/session";
import { loadGroupMember, loadGroupRoom } from "@/lib/ver-juntos/group-store";
import { GUEST_COOKIE, isExpired } from "@/lib/ver-juntos/core";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espera · Ver juntos" } as const;

/** Waiting for the other person (FIL-I68-5): only their progress, never their answers; it refreshes by itself. */
export default async function EsperaPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const room = sala ? await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, sala), columns: { capacity: true, expiresAt: true } }) : null;
  if (sala && room && room.capacity > 2) {
    // FIL-I94-2 · a group room: only its members open it; the shared screen refreshes by itself.
    const [user, jar] = await Promise.all([getLiveSessionUser(), cookies()]);
    const member = !isExpired(room.expiresAt, new Date()) ? await loadGroupMember(sala, { userId: user?.id, guestKey: jar.get(GUEST_COOKIE)?.value }) : null;
    const view = member ? await loadGroupRoom(sala, member.id) : null;
    if (view) {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host");
      const proto = h.get("x-forwarded-proto") ?? (host && (host.startsWith("localhost") || host.startsWith("127.")) ? "http" : "https");
      return (
        <main className="flex flex-col gap-3">
          <AutoRefresh />
          <GroupRoom view={view} link={view.link && host ? `${proto}://${host}${view.link}` : null} />
        </main>
      );
    }
  }
  const voter = sala ? await resolveRoomVoter(sala) : null;
  const status = sala && voter ? await loadRoomStatus(sala, voter) : null;
  if (!sala || !status) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Espera</h1>
        <p className="rounded-2xl border p-4 text-sm">No encontramos esta sala. Abre el enlace de invitación otra vez.</p>
      </main>
    );
  }
  if (status.state === "resultado") redirect(`${VER_JUNTOS_PATH}/resultado?sala=${sala}`);
  if (status.state === "votando") redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${sala}`);
  const waitingGuest = status.state === "esperando-invitado";
  return (
    <main className="flex flex-col gap-3">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold">Espera</h1>
      {waitingGuest ? (
        <p className="text-sm opacity-70">Falta que la otra persona abra tu enlace.</p>
      ) : (
        <>
          <p className="text-sm opacity-70">Ya terminaste. Falta que la otra persona termine.</p>
          <Progress progress={{ total: status.total, mine: status.mine, theirs: status.theirs, joined: true }} />
        </>
      )}
      <p className="text-xs opacity-70">Esta pantalla se actualiza sola. También puedes volver más tarde.</p>
      <Link href={`${VER_JUNTOS_PATH}/resultado?sala=${sala}`} className="rounded-full border px-4 py-3 text-center text-sm">
        Actualizar
      </Link>
    </main>
  );
}
