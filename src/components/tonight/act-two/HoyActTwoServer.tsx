import type { Platform } from "@/db";
import { ActTwoActionsProvider } from "@/components/tonight/act-two/ActTwoActions";
import { HoyActTwo } from "@/components/tonight/act-two/HoyActTwo";
import { HoyPeek } from "@/components/tonight/act-two/HoyPeek";
import { getAssignableLists, getUserListMembershipIndex, getUserTmdbIndex } from "@/lib/queries";
import { getGems, getSeedRail, getServiceCharts } from "@/lib/service-charts-store";
import { actTwoStamp, chartPlatformsFor } from "@/lib/service-charts";
import { getRecienLlego } from "@/lib/recien-llego-store";
import { getPinnedTonightTitleId } from "@/lib/tonight-store";
import { countUserSignals, loadAfinaCards } from "@/lib/cold-start-store";
import { afinaMode } from "@/lib/tonight/cold-start";
import { loadJuegosTiles } from "@/lib/juegos/store";

/**
 * Loads Hoy's second act (FIL-I47-1) in its own Suspense boundary, so the sala never waits on it.
 * Database only: the rankings and arrival dates come from the nightly crons.
 */
export const HoyActTwoServer = async ({
  userId,
  userPlatforms,
  place = "que-ver",
}: {
  userId: string;
  userPlatforms: Platform[];
  /** `inicio` (FIL-I85-3): only the ranking and «Recién llegó», which moved there from under the deck. */
  place?: "que-ver" | "inicio";
}) => {
  const now = new Date();
  if (place === "inicio") {
    // Extra on Inicio (FIL-88): a failed read hides the block, never the page (no error.tsx).
    return inicioActTwo(userId, userPlatforms, now).catch(() => null);
  }
  const [charts, recienLlego, seedRail, juegos] = await Promise.all([
    getServiceCharts(userPlatforms),
    getRecienLlego(userId, userPlatforms, now).catch(() => ({ arrivals: [], platforms: [] })),
    getSeedRail(userId),
    // Juegos' block (FIL-I50-2, entry B): if it fails it is simply not there.
    loadJuegosTiles(userId, now).catch(() => []),
  ]);
  const gems = await getGems(userId, userPlatforms, charts);
  // The ranking and «Recién llegó» live on Inicio (FIL-I85-3): with nothing else to show, no act.
  if (gems.length === 0 && !seedRail && juegos.length === 0) {
    const known = await countUserSignals(userId).catch(() => null);
    if (known == null || afinaMode(known) === "hidden") {
      return null;
    }
  }
  const [existing, lists, memberships, pinnedTitleId, signals] = await Promise.all([
    getUserTmdbIndex(),
    getAssignableLists(),
    getUserListMembershipIndex(),
    getPinnedTonightTitleId(userId),
    countUserSignals(userId).catch(() => null),
  ]);
  // «Afina tu gusto» (FIL-I47-3): only while Hoy knows little (≤ 40 signals).
  const afinaCards =
    signals != null && afinaMode(signals) !== "hidden" ? await loadAfinaCards(userId, userPlatforms).catch(() => []) : [];
  return (
    <ActTwoActionsProvider
      existing={existing}
      lists={lists.map(({ id, name, slug }) => ({ id, name, slug }))}
      memberships={memberships}
      pinnedTitleId={pinnedTitleId}
    >
      <HoyPeek />
      <HoyActTwo
        userPlatforms={userPlatforms}
        charts={charts}
        recienLlego={recienLlego}
        now={now.toISOString()}
        stamp={actTwoStamp(charts, recienLlego.arrivals)}
        afina={signals != null && afinaCards.length > 0 ? { cards: afinaCards, signals } : null}
        signals={signals}
        gems={gems}
        seedRail={seedRail}
        juegos={juegos}
      />
    </ActTwoActionsProvider>
  );
};

/** Top 10 en México and «Recién llegó» on Inicio (FIL-I85-3). */
const inicioActTwo = async (userId: string, userPlatforms: Platform[], now: Date) => {
  const [charts, recienLlego] = await Promise.all([
    getServiceCharts(userPlatforms),
    getRecienLlego(userId, userPlatforms, now).catch(() => ({ arrivals: [], platforms: [] })),
  ]);
  if (chartPlatformsFor(userPlatforms, charts).length === 0 && recienLlego.arrivals.length === 0) {
    return null;
  }
  const [existing, lists, memberships, pinnedTitleId] = await Promise.all([
    getUserTmdbIndex(),
    getAssignableLists(),
    getUserListMembershipIndex(),
    getPinnedTonightTitleId(userId),
  ]);
  return (
    <ActTwoActionsProvider existing={existing} lists={lists.map(({ id, name, slug }) => ({ id, name, slug }))} memberships={memberships} pinnedTitleId={pinnedTitleId}>
      <HoyActTwo
        place="inicio"
        userPlatforms={userPlatforms}
        charts={charts}
        recienLlego={recienLlego}
        now={now.toISOString()}
        stamp={actTwoStamp(charts, recienLlego.arrivals)}
        afina={null}
        signals={null}
        gems={[]}
        seedRail={null}
      />
    </ActTwoActionsProvider>
  );
};
