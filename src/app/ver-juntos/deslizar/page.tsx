import { DeslizarDeck } from "@/components/ver-juntos/DeslizarDeck";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { loadDeckFor } from "@/lib/ver-juntos/votes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deslizar · Ver juntos" } as const;

/** Swipe the room's deck (FIL-I68-4). The room comes in `?sala=`; step 2 links the invite to it. */
export default async function DeslizarPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const voter = sala ? await resolveRoomVoter(sala) : null;
  const deck = sala && voter ? await loadDeckFor(sala, voter) : null;
  return (
    <main className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Deslizar</h1>
      {deck && sala && deck.cards.length > 0 ? (
        <DeslizarDeck roomId={sala} cards={deck.cards} initialVoted={deck.voted} />
      ) : (
        <p className="rounded-2xl border p-4 text-sm">Aún no hay tarjetas. Abre la sala desde tu enlace de invitación.</p>
      )}
    </main>
  );
}
