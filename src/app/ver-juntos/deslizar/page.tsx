import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";
import { DeslizarDeck } from "@/components/ver-juntos/DeslizarDeck";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";
import { loadRoomProgress } from "@/lib/ver-juntos/rooms-store";
import { loadDeckFor } from "@/lib/ver-juntos/votes";
import { NoticeBox } from "./NoticeBox";
import { deckNotice } from "./notices";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deslizar · Ver juntos" } as const;

/**
 * Swipe the room's deck (FIL-I68-4). The room comes in `?sala=`. FIL-I83-4: both people's progress
 * (counts only, refreshed by itself) and notices that say what to do when the cards are not there.
 */
export default async function DeslizarPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const voter = sala ? await resolveRoomVoter(sala) : null;
  if (!sala || !voter) {
    return (
      <main className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Deslizar</h1>
        <NoticeBox
          notice={{
            kind: "sin-titulos",
            title: "No encontramos esta sala",
            body: "El enlace pudo caducar (dura 48 horas) o ya lo usó otra persona. Pide un enlace nuevo a quien te invitó, o crea tu propia sala.",
          }}
        >
          <Link href={VER_JUNTOS_PATH} className="rounded-full border px-4 py-3 text-center">
            Crear una sala
          </Link>
        </NoticeBox>
      </main>
    );
  }
  const [deck, progress, room] = await Promise.all([
    loadDeckFor(sala, voter),
    loadRoomProgress(sala, voter),
    db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, sala), columns: { createdAt: true } }),
  ]);
  const notice = deckNotice({ cards: deck.cards.length, createdAt: room?.createdAt ?? new Date(0), now: new Date() });
  return (
    <main className="flex flex-col gap-3">
      <AutoRefresh everyMs={notice?.kind === "preparando" ? 4_000 : 15_000} />
      <h1 className="text-2xl font-semibold">Deslizar</h1>
      {notice ? (
        <NoticeBox notice={notice}>
          {notice.kind === "sin-titulos" ? (
            <Link href={VER_JUNTOS_PATH} className="rounded-full border px-4 py-3 text-center">
              Volver a Ver juntos
            </Link>
          ) : null}
        </NoticeBox>
      ) : null}
      {deck.cards.length > 0 ? <DeslizarDeck roomId={sala} cards={deck.cards} initialVoted={deck.voted} progress={progress} /> : null}
    </main>
  );
}
