import { redirect } from "next/navigation";
import { AutoRefresh } from "@/components/ver-juntos/AutoRefresh";
import { CloseRoom } from "@/components/ver-juntos/CloseRoom";
import { NextRound } from "@/components/ver-juntos/NextRound";
import { ResultCard } from "@/components/ver-juntos/ResultCard";
import { RoomGone } from "@/components/ver-juntos/RoomGone";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { getLiveSessionUser } from "@/lib/session";
import { VER_JUNTOS_PATH, type RoomMatch } from "@/lib/ver-juntos/core";
import { showsCounts, yesLabel } from "@/lib/ver-juntos/group-result";
import { loadGroupResult, type ScoredMatch } from "@/lib/ver-juntos/group-result-store";
import { matchHref } from "@/lib/ver-juntos/match";
import { loadRoomResult, loadRoomStatus } from "@/lib/ver-juntos/match-store";
import { loadSeat, type RoomSeat } from "@/lib/ver-juntos/seat";
import { currentViewer } from "@/lib/ver-juntos/viewer";
import { titleWatchIds } from "@/lib/watch-ids";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resultado · Ver juntos" } as const;

const NO_MATCH = "Nadie coincidió. Estas son las que más se acercaron:";

const hrefOf = async (match: RoomMatch) => {
  const ids = match.platformKey && match.tmdbId ? await titleWatchIds(match.kind, match.tmdbId) : null;
  return matchHref(match.platformKey, match.kind, match.title, ids);
};
const withLinks = (matches: RoomMatch[]) => Promise.all(matches.map(async (match) => ({ match, href: await hrefOf(match) })));
const withScoredLinks = (list: ScoredMatch[]) => Promise.all(list.map(async (item) => ({ ...item, href: await hrefOf(item.match) })));

/** The result (FIL-I68-5): what matched and where to watch it together, for two or for a group. */
export default async function ResultadoPage({ searchParams }: { searchParams: Promise<{ sala?: string }> }) {
  const { sala } = await searchParams;
  const seat = sala ? await loadSeat(sala) : null;
  if (!seat) return <RoomGone title="Resultado" signedIn={(await getLiveSessionUser()) != null} />;
  return seat.group ? <GroupResultado seat={seat} /> : <PairResultado seat={seat} />;
}

async function PairResultado({ seat }: { seat: Extract<RoomSeat, { group: false }> }) {
  const { roomId } = seat;
  const status = await loadRoomStatus(roomId, seat.voter);
  if (status?.state === "votando") redirect(`${VER_JUNTOS_PATH}/deslizar?sala=${roomId}`);
  const result = status?.state === "resultado" ? await loadRoomResult(roomId) : null;
  if (!result) redirect(`${VER_JUNTOS_PATH}/espera?sala=${roomId}`);
  const matched = result.matches.length > 0;
  const shown = await withLinks(matched ? result.matches : result.closest);
  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh />
      <PageHeader title="Resultado" backHref={seat.signedIn ? VER_JUNTOS_PATH : undefined} backLabel="Volver a Ver juntos" />
      {/* Two people who say no to everything also «agree»: without a match the number would only confuse. */}
      {matched && result.compatibility != null ? (
        <p className="text-base text-paper" data-testid="vj-compat">
          <span className="font-serif text-5xl">{result.compatibility}%</span> de compatibilidad
        </p>
      ) : null}
      <p className="text-base text-paper">
        {!matched ? NO_MATCH : shown.length === 1 ? "Les gustó esta:" : `Les gustaron estas ${shown.length}:`}
      </p>
      <ul className="flex flex-col gap-3">
        {shown.map(({ match, href }) => (
          <ResultCard key={match.cardId} match={match} href={href} nobodyHasIt="Ninguna plataforma que tengan los dos la incluye en México." />
        ))}
      </ul>
      <NextRound roomId={roomId} round={seat.round} group={false} />
      {seat.isHost ? <CloseRoom roomId={roomId} /> : null}
    </div>
  );
}

/** FIL-I94-3 · two levels: what everyone wants, then «Casi»; with no match, what came closest. */
async function GroupResultado({ seat }: { seat: Extract<RoomSeat, { group: true }> }) {
  const { roomId } = seat;
  const roomHref = `${VER_JUNTOS_PATH}/espera?sala=${roomId}`;
  const group = await loadGroupResult(roomId, await currentViewer());
  if (group.state !== "resultado") redirect(roomHref);
  const [everyone, casi, liked] = await Promise.all([withScoredLinks(group.everyone), withScoredLinks(group.casi), withScoredLinks(group.liked)]);
  const list = (items: typeof everyone, score: boolean) => (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <ResultCard
          key={item.match.cardId}
          match={item.match}
          href={item.href}
          detail={score && showsCounts(item.of) ? yesLabel(item) : null}
          nobodyHasIt="Ninguna plataforma que tengan todos la incluye en México."
        />
      ))}
    </ul>
  );
  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh />
      <PageHeader title="Resultado" backHref={roomHref} backLabel="Volver a la sala" />
      {group.late ? (
        <div className="vj-panel flex flex-col gap-3 p-4" data-testid="vj-late">
          <p className="text-base text-paper">Ya terminaron {group.finished} personas. Acaba tus tarjetas para que tu opinión también cuente.</p>
          <Button href={`${VER_JUNTOS_PATH}/deslizar?sala=${roomId}`} size="lg">
            Seguir deslizando
          </Button>
        </div>
      ) : null}
      {everyone.length > 0 ? (
        <section className="flex flex-col gap-3" data-testid="vj-todos">
          <h2 className="text-base text-paper">{everyone.length === 1 ? "La quieren todos:" : `Las ${everyone.length} que quieren todos:`}</h2>
          {list(everyone, false)}
        </section>
      ) : (
        <section className="flex flex-col gap-3" data-testid="vj-ninguna">
          <p className="text-base text-paper">{NO_MATCH}</p>
          {list(casi.length > 0 ? casi : liked, true)}
        </section>
      )}
      {everyone.length > 0 && casi.length > 0 ? (
        <section className="flex flex-col gap-3" data-testid="vj-casi">
          <h2 className="font-serif text-2xl text-paper">Casi</h2>
          {list(casi, true)}
        </section>
      ) : null}
      {group.late ? null : <NextRound roomId={roomId} round={group.round} group />}
      {seat.isHost ? <CloseRoom roomId={roomId} /> : null}
    </div>
  );
}
