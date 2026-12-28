import { redirect } from "next/navigation";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { CloseRoom } from "@/components/ver-juntos/CloseRoom";
import { GroupRoom } from "@/components/ver-juntos/GroupRoom";
import { Progress } from "@/components/ver-juntos/Progress";
import { RoomGone } from "@/components/ver-juntos/RoomGone";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { getLiveSessionUser } from "@/lib/session";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadGroupRoom } from "@/lib/ver-juntos/group-store";
import { loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { requestOrigin } from "@/lib/ver-juntos/origin";
import { loadPartnerName, loadSeat } from "@/lib/ver-juntos/seat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espera · Ver juntos" } as const;

/**
 * Waiting for the other person (FIL-I68-5): only their progress, never their answers; it refreshes by
 * itself. For a group (FIL-I94-2) it is the room everyone shares.
 */
export default async function EsperaPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const seat = sala ? await loadSeat(sala) : null;
  const backHref = seat?.signedIn ? VER_JUNTOS_PATH : undefined;

  if (seat?.group) {
    const view = await loadGroupRoom(seat.roomId, seat.memberId);
    if (view) {
      return (
        <div className="flex flex-col gap-5">
          <AutoRefresh />
          <PageHeader title="Sala del grupo" backHref={backHref} backLabel="Volver a Ver juntos" />
          <GroupRoom view={view} link={view.link ? `${await requestOrigin()}${view.link}` : null} />
          {seat.isHost ? <CloseRoom roomId={seat.roomId} /> : null}
        </div>
      );
    }
  }

  const status = seat && !seat.group ? await loadRoomStatus(seat.roomId, seat.voter) : null;
  if (!seat || seat.group || !status) return <RoomGone title="La sala" signedIn={(await getLiveSessionUser()) != null} />;
  if (status.state === "resultado") redirect(`${VER_JUNTOS_PATH}/resultado?sala=${seat.roomId}`);
  if (status.state === "votando") redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${seat.roomId}`);
  const partner = await loadPartnerName(seat.roomId, seat.voter);
  const waitingGuest = status.state === "esperando-invitado";
  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh />
      <PageHeader title="Espera" backHref={backHref} backLabel="Volver a Ver juntos" />
      <p className="text-base text-paper">
        {waitingGuest ? "Falta que la otra persona abra tu enlace." : `Ya terminaste. Falta que ${partner ?? "la otra persona"} termine.`}
      </p>
      {waitingGuest ? null : (
        <Progress progress={{ total: status.total, mine: status.mine, theirs: status.theirs, joined: true }} partner={partner} />
      )}
      <p className="text-sm text-[#c3cad0]">Esta pantalla se actualiza sola. También puedes volver más tarde.</p>
      <Button href={`${VER_JUNTOS_PATH}/resultado?sala=${seat.roomId}`} variant="secondary" size="lg" className="w-full">
        Actualizar
      </Button>
      {seat.isHost ? <CloseRoom roomId={seat.roomId} /> : null}
    </div>
  );
}
