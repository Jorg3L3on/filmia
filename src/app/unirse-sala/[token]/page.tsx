import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { joinGroupRoomAction, joinRoomAction } from "@/app/actions/ver-juntos";
import { getLiveSessionUser } from "@/lib/session";
import { roomScreenPath, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadGroupMember, loadGroupRoom } from "@/lib/ver-juntos/group-store";
import { GUEST_COOKIE, isRoomMember, readInvite } from "@/lib/ver-juntos/invite";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ver juntos · Filmia",
  robots: { index: false, follow: false },
};

const NOTICE = {
  llena: { title: "Sala llena", body: "Ya están las 6 personas que caben. Pide a quien te invitó que cree otra sala." },
  usado: { title: "Este enlace ya se usó", body: "Cada enlace sirve para una sola persona. Pide a quien te invitó que cree una sala nueva." },
  caducado: { title: "Este enlace caducó", body: "Los enlaces duran 48 horas. Pide a quien te invitó que cree una sala nueva." },
  "no-existe": { title: "No encontramos este enlace", body: "Revisa que esté completo o pide uno nuevo a quien te invitó." },
} as const;

/**
 * `/unirse-sala/[token]` (FIL-I68-2, outside the session wall): welcome of whoever opens the link of a
 * room for two, with or without an account. The page never consumes the link; «Empezar» does.
 */
export default async function UnirseSalaPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ nombre?: string }> }) {
  const [{ token }, { nombre }] = await Promise.all([params, searchParams]);
  const [invite, user, jar] = await Promise.all([readInvite(token), getLiveSessionUser(), cookies()]);
  const who = { userId: user?.id, guestKey: jar.get(GUEST_COOKIE)?.value };
  const isGroup = (invite.room?.capacity ?? 2) > 2;
  if (invite.room && isGroup) {
    // FIL-I94-2 · the link of a group is never spent: whoever is in goes back in, the rest take a seat or see why not.
    if (await loadGroupMember(invite.room.id, who)) redirect(`${VER_JUNTOS_PATH}/espera?sala=${invite.room.id}`);
    if (invite.state === "abierto") {
      const view = await loadGroupRoom(invite.room.id, null);
      return (
        <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-8">
          {view?.full ? (
            <div data-sala-aviso="llena" className="flex flex-col gap-3">
              <h1 className="text-2xl font-semibold">{NOTICE.llena.title}</h1>
              <p className="text-sm opacity-70">{NOTICE.llena.body}</p>
              <Link href="/registro" className="text-sm underline">Conocer Filmia</Link>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-semibold">Te invitaron a ver juntos</h1>
              <p className="text-sm opacity-70">Un grupo desliza el mismo mazo y Filmia te dice qué quieren todos.{user ? "" : " No necesitas cuenta."}</p>
              <form action={joinGroupRoomAction.bind(null, token)} className="flex flex-col gap-3">
                {user ? null : (
                  <label className="flex flex-col gap-1 text-sm">
                    Tu nombre
                    <input name="nombre" required maxLength={30} autoComplete="given-name" className="rounded-xl border bg-transparent px-3 py-2" />
                    {nombre === "falta" ? <span role="alert" className="text-xs">Escribe tu nombre para entrar.</span> : null}
                  </label>
                )}
                <button type="submit" className="w-full rounded-full border px-4 py-3 text-sm" data-sala="entrar-grupo">
                  Entrar
                </button>
              </form>
            </>
          )}
        </main>
      );
    }
  }
  const member = invite.room ? isRoomMember(invite.room, who) : false;

  // FIL-I83-2 · either of the two opening the link goes back in; the link is never spent here. A guest
  // without an account cannot pass the session wall of the room screen, so they go to the cards.
  if (member && invite.room) redirect(user ? roomScreenPath(invite.room.id) : `${VER_JUNTOS_PATH}/deslizar?sala=${invite.room.id}`);

  let content;
  if (invite.state === "abierto") {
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
