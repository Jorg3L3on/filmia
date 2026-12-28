import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { DeslizarDeck } from "@/components/ver-juntos/DeslizarDeck";
import { RoomGone } from "@/components/ver-juntos/RoomGone";
import { Button } from "@/components/Button";
import { BackDisc, PageHeader } from "@/components/PageHeader";
import { getLiveSessionUser } from "@/lib/session";
import { roomScreenPath, VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadGroupRoom } from "@/lib/ver-juntos/group-store";
import { loadRoomProgress } from "@/lib/ver-juntos/rooms-store";
import { loadPartnerName, loadSeat, type RoomSeat } from "@/lib/ver-juntos/seat";
import { loadDeckFor } from "@/lib/ver-juntos/votes";
import { NoticeBox } from "./NoticeBox";
import { deckNotice } from "./notices";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deslizar · Ver juntos" } as const;

/** How far the others are, in one line: counts only, never what anyone answered. */
const othersLine = async (seat: RoomSeat): Promise<string> => {
  if (seat.group) {
    const view = await loadGroupRoom(seat.roomId, seat.memberId);
    const others = view?.faces.filter((face) => !face.me) ?? [];
    if (others.length === 0) return "Aún no entra nadie más.";
    const finished = others.filter((face) => face.total > 0 && face.answered >= face.total).length;
    const people = others.length === 1 ? "Hay 1 persona más" : `Hay ${others.length} personas más`;
    return finished === 0 ? people : `${people} · ${finished === 1 ? "1 ya terminó" : `${finished} ya terminaron`}`;
  }
  const [progress, partner] = await Promise.all([loadRoomProgress(seat.roomId, seat.voter), loadPartnerName(seat.roomId, seat.voter)]);
  const name = partner ?? "La otra persona";
  if (!progress?.joined) return `${name} aún no entra.`;
  return `${name} lleva ${progress.theirs} de ${progress.total}. Nunca ves qué respondió.`;
};

/**
 * Swipe the room's deck (FIL-I68-4). The room comes in `?sala=`. FIL-I83-4: the others' progress
 * (counts only, refreshed by itself) and notices that say what to do when the cards are not there.
 * FIL-141: also for each person of a group.
 */
export default async function DeslizarPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const seat = sala ? await loadSeat(sala) : null;
  if (!seat) return <RoomGone title="Deslizar" signedIn={(await getLiveSessionUser()) != null} />;

  const [deck, others] = await Promise.all([loadDeckFor(seat.roomId, seat.voter), othersLine(seat)]);
  const notice = deckNotice({ cards: deck.cards.length, createdAt: seat.createdAt, now: new Date(), round: deck.round });
  const waitHref = `${VER_JUNTOS_PATH}/espera?sala=${seat.roomId}`;
  // Without an account there is nothing behind a room for two: its other screens lead back here.
  const backHref = seat.group ? waitHref : seat.signedIn ? roomScreenPath(seat.roomId) : null;

  if (deck.cards.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <AutoRefresh everyMs={4_000} />
        <PageHeader title="Deslizar" backHref={backHref ?? undefined} backLabel="Volver a la sala" />
        {notice ? (
          <NoticeBox notice={notice}>
            {notice.kind === "sin-titulos" && seat.signedIn ? (
              <Button href={VER_JUNTOS_PATH} className="mt-2 w-full">
                Ir a Ver juntos
              </Button>
            ) : null}
          </NoticeBox>
        ) : null}
      </div>
    );
  }
  return (
    <>
      <AutoRefresh />
      <DeslizarDeck
        // Other cards (another round, or redone because someone came in) are another deck.
        key={`${deck.round}-${deck.cards[0].id}`}
        roomId={seat.roomId}
        cards={deck.cards}
        initialVoted={deck.voted}
        doneHref={waitHref}
        doneLabel={seat.group ? "Volver a la sala" : "Ver el resultado"}
        back={backHref ? <BackDisc href={backHref} label="Volver a la sala" /> : null}
        others={<p className="text-sm leading-snug text-[#c3cad0]" data-avance="otro">{others}</p>}
        notice={notice ? <NoticeBox notice={notice} /> : null}
      />
    </>
  );
}
