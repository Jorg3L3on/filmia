import { notFound } from "next/navigation";
import { NavLabel } from "@/components/NavOriginTracker";
import { Marco } from "@/components/quinielas/Marco";
import { QuinielaBallotSummary } from "@/components/quinielas/QuinielaBallotSummary";
import { QuinielaSoon } from "@/components/quinielas/QuinielaSoon";
import { loadBallot, loadCategories } from "@/lib/quinielas/ballot-load";
import { getCeremony, quinielaToday } from "@/lib/quinielas/ceremonies";
import { ceremonyInfo } from "@/lib/quinielas/hub-core";
import { getWinners, winnerIds } from "@/lib/quinielas/store";
import { ballotPosters, formatClose } from "@/lib/quinielas/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu boleta" } as const;

/** «Tu boleta» (FIL-I51-2): the whole ballot of a ceremony in a list, with the image to share. */
export default async function BoletaPage({ params }: { params: Promise<{ ceremonia: string }> }) {
  const userId = await requireUserId();
  const file = getCeremony((await params).ceremonia);
  if (!file) {
    notFound();
  }
  const ceremony = ceremonyInfo(file);
  const { season, categories, votes } = await loadBallot(userId, file.id);
  const winners = season.phase === "cerrada" ? await getWinners(file.id) : {};
  const closed = season.phase === "pronto" || categories.length === 0;
  const nominees = closed ? ((await loadCategories(file.id)) ?? []) : categories;
  return (
    <Marco fondo={ballotPosters(nominees, 1)[0]}>
      <NavLabel label="Tu boleta" />
      {closed ? (
        <QuinielaSoon ceremony={ceremony} dates={file} today={quinielaToday()} categories={nominees} />
      ) : (
        <QuinielaBallotSummary
          ceremony={ceremony}
          categories={categories}
          votes={votes}
          winners={winnerIds(winners)}
          open={season.phase === "abierta"}
          closesLabel={season.closesAt ? formatClose(season.closesAt) : ""}
        />
      )}
    </Marco>
  );
}
