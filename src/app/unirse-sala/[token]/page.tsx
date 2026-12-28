import "@/components/ver-juntos/ver-juntos.css";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/Button";
import { JoinRoom } from "@/components/ver-juntos/JoinRoom";
import { getLiveSessionUser } from "@/lib/session";
import { roomScreenPath, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadGroupMember, loadGroupRoom } from "@/lib/ver-juntos/group-store";
import { GUEST_COOKIE, isRoomMember, readInvite } from "@/lib/ver-juntos/invite";
import { loadHostName } from "@/lib/ver-juntos/seat";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ver juntos · Filmia",
  robots: { index: false, follow: false },
};

const NOTICE = {
  llena: { title: "Sala llena", body: "Ya están las 6 personas que caben. Pide a quien te invitó que cree otra sala." },
  usado: { title: "Este enlace ya se usó", body: "Cada enlace sirve para una sola persona. Pide a quien te invitó que cree una sala nueva." },
  caducado: { title: "Este enlace ya no sirve", body: "Las salas duran 48 horas, o hasta que alguien las cierra. Pide a quien te invitó que cree una sala nueva." },
  "no-existe": { title: "No encontramos este enlace", body: "Revisa que esté completo o pide uno nuevo a quien te invitó." },
} as const;

const Panel = ({ title, body, children, notice }: { title: string; body: string; children: ReactNode; notice?: keyof typeof NOTICE }) => (
  <div className="mx-auto w-full max-w-md">
    <section className="vj-panel flex flex-col gap-5 p-5" data-sala-aviso={notice}>
      <div className="flex flex-col gap-2">
        <h1 className="text-balance font-serif text-3xl leading-tight text-paper">{title}</h1>
        <p className="text-base text-[#d3d9de]">{body}</p>
      </div>
      {children}
    </section>
  </div>
);

/**
 * `/unirse-sala/[token]` (FIL-I68-2, outside the session wall): welcome of whoever opens the link of a
 * room, with or without an account. The page never consumes the link; «Empezar» does.
 */
export default async function UnirseSalaPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ nombre?: string }> }) {
  const [{ token }, { nombre }] = await Promise.all([params, searchParams]);
  const [invite, user, jar] = await Promise.all([readInvite(token), getLiveSessionUser(), cookies()]);
  const { room, state } = invite;
  const who = { userId: user?.id, guestKey: jar.get(GUEST_COOKIE)?.value };
  const isGroup = (room?.capacity ?? 2) > 2;
  const open = state === "abierto";

  const notice = (key: keyof typeof NOTICE) => (
    <Panel {...NOTICE[key]} notice={key}>
      {user ? (
        <Button href={VER_JUNTOS_PATH} variant="secondary" size="lg">
          Ir a Ver juntos
        </Button>
      ) : (
        <Button href="/registro" variant="secondary" size="lg">
          Crear cuenta en Filmia
        </Button>
      )}
    </Panel>
  );

  if (room && isGroup) {
    // FIL-I94-2 · the link of a group is never spent: whoever is in goes back in, the rest take a seat or see why not.
    if (await loadGroupMember(room.id, who)) redirect(`${VER_JUNTOS_PATH}/espera?sala=${room.id}`);
    if (open && (await loadGroupRoom(room.id, null))?.full) return notice("llena");
  } else if (room && isRoomMember(room, who)) {
    // FIL-I83-2 · either of the two opening the link goes back in; the link is never spent here. A guest
    // without an account cannot pass the session wall of the room screen, so they go to the cards.
    redirect(user ? roomScreenPath(room.id) : `${VER_JUNTOS_PATH}/deslizar?sala=${room.id}`);
  }
  if (!open || !room) return notice(state === "abierto" ? "no-existe" : state);

  const host = await loadHostName(room.hostUserId);
  const noAccount = user ? "" : " No necesitas cuenta.";
  return (
    <Panel
      title={host ? `${host} te invita a ver juntos` : "Te invitaron a ver juntos"}
      body={
        isGroup
          ? `Cada quien responde sí o no a las mismas tarjetas y Filmia les dice qué quieren todos.${noAccount}`
          : `Responde sí o no a 24 tarjetas y Filmia les dice en qué coinciden.${noAccount}`
      }
    >
      <JoinRoom token={token} group={isGroup} askName={isGroup && !user} nameMissing={nombre === "falta"} />
    </Panel>
  );
}
