import "@/components/juegos/portada/extras.css";
import { NavLabel } from "@/components/NavOriginTracker";
import { TandaGame } from "@/components/juegos/TandaGame";
import { epochLabel, epochsOfDay, mondayOf, tandaDayOf } from "@/lib/juegos/tanda/core";
import { openTanda, tandaCorte, type TandaState } from "@/lib/juegos/tanda/store";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "La tanda" } as const;

/** La tanda (FIL-I50-4, daily since FIL-I80): the day's five, dealt on the first visit of the day. No dock while playing. */
export default async function TandaPage() {
  const userId = await requireUserId();
  const now = new Date();
  const day = tandaDayOf(now);
  const fallback: TandaState = { day, week: mondayOf(day), round: 1, epoch: epochLabel(epochsOfDay(day).main), cards: [], unavailable: true };
  const state = await openTanda(userId, now).catch(() => fallback);
  const finished = state.cards.length > 0 && state.cards.every((card) => card.answer);
  // A finished tanda opens on its Corte.
  const corte = finished ? await tandaCorte(userId, now).catch(() => null) : null;
  return (
    <div className="tanda-screen flex w-full flex-1 flex-col">
      <NavLabel label="La tanda" />
      <div className="ex ex-pagina flex-1 !pb-0" data-tinte="tanda">
        <div className="ex-ambiente" aria-hidden="true" />
        <TandaGame key={state.day} initialState={state} initialCorte={corte} />
      </div>
    </div>
  );
}
