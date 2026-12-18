import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { joinRoomAction } from "@/app/actions/ver-juntos";
import { getLiveSessionUser } from "@/lib/session";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { GUEST_COOKIE, isRoomMember, readInvite } from "@/lib/ver-juntos/invite";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ver juntos · Filmia",
  robots: { index: false, follow: false },
};

const NOTICE = {
  usado: { title: "Este enlace ya se usó", body: "Cada enlace sirve para una sola persona. Pide a quien te invitó que cree una sala nueva." },
  caducado: { title: "Este enlace caducó", body: "Los enlaces duran 48 horas. Pide a quien te invitó que cree una sala nueva." },
  "no-existe": { title: "No encontramos este enlace", body: "Revisa que esté completo o pide uno nuevo a quien te invitó." },
} as const;

/**
 * `/unirse-sala/[token]` (FIL-I68-2, outside the session wall): welcome of whoever opens the link of a
 * room for two, with or without an account. The page never consumes the link; «Empezar» does.
 */
export default async function UnirseSalaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, user, jar] = await Promise.all([readInvite(token), getLiveSessionUser(), cookies()]);
  const who = { userId: user?.id, guestKey: jar.get(GUEST_COOKIE)?.value };
  const member = invite.room ? isRoomMember(invite.room, who) : false;

  let content;
  if (member) {
    const isHost = !!user && user.id === invite.room?.hostUserId;
    content = (
      <>
        <h1 className="text-2xl font-semibold">{isHost ? "Este es tu enlace" : "Ya estás en la sala"}</h1>
        <p className="text-sm opacity-70">{isHost ? "Mándalo a una persona: sirve una sola vez." : "Sigue deslizando donde te quedaste."}</p>
        <Link href={`${VER_JUNTOS_PATH}/deslizar?sala=${invite.room?.id}`} className="rounded-full border px-4 py-3 text-center text-sm">
          Ir a deslizar
        </Link>
      </>
    );
  } else if (invite.state === "abierto") {
    content = (
      <>
        <h1 className="text-2xl font-semibold">Te invitaron a ver juntos</h1>
        <p className="text-sm opacity-70">Desliza sí o no en 24 tarjetas; Filmia te dice qué coincide. No necesitas cuenta.</p>
        <form action={joinRoomAction.bind(null, token)}>
          <button type="submit" className="w-full rounded-full border px-4 py-3 text-sm" data-sala="empezar">
            Empezar
          </button>
        </form>
      </>
    );
  } else {
    const notice = NOTICE[invite.state];
    content = (
      <div data-sala-aviso={invite.state} className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">{notice.title}</h1>
        <p className="text-sm opacity-70">{notice.body}</p>
        <Link href="/registro" className="text-sm underline">Conocer Filmia</Link>
      </div>
    );
  }
  return <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-8">{content}</main>;
}
