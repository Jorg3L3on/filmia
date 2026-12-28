import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NavLabel } from "@/components/NavOriginTracker";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { Abanico, Marco } from "@/components/quinielas/Marco";
import { QuinielaGroupJoin } from "@/components/quinielas/QuinielaGroupControls";
import { getCeremony } from "@/lib/quinielas/ceremonies";
import { getGroupByToken, groupSize, isGroupMember } from "@/lib/quinielas/groups";
import { ceremonyInfo } from "@/lib/quinielas/hub-core";
import { ballotPosters, toBallotCategories } from "@/lib/quinielas/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Quinielas de premios", robots: { index: false, follow: false } };

/**
 * An invite to a quiniela group (FIL-I51-3). Signed out, the proxy sends it through sign-in and
 * back here. A wrong or regenerated link is a 404, with nothing about the group.
 */
export default async function UnirsePage({ params }: { params: Promise<{ token: string }> }) {
  const userId = await requireUserId();
  const { token } = await params;
  const group = await getGroupByToken(token);
  const file = group ? getCeremony(group.ceremonyId) : null;
  if (!group || !file) {
    notFound();
  }
  if (await isGroupMember(group.id, userId)) {
    redirect(`/extras/quinielas/grupo/${group.id}`);
  }
  const ceremony = ceremonyInfo(file);
  const [people, posters] = [await groupSize(group.id), ballotPosters(toBallotCategories(file))];
  return (
    <Marco fondo={posters[0]}>
      <NavLabel label={ceremony.title} />
      <section className="ex-tarjeta" data-quiniela-join>
        <Abanico posters={posters} />
        <div className="qn-reto">
          <PersonAvatar person={{ id: group.ownerId, name: group.ownerName }} size={44} />
          <p className="qn-dice">
            {group.ownerName} te reta en la {ceremony.title.charAt(0).toLowerCase()}
            {ceremony.title.slice(1)}
          </p>
          <h1 className="ex-sf">{group.name}</h1>
          <p className="qn-dice">
            Di quién gana cada categoría y vean quién atina más. {people > 1 ? `Ya son ${people}; ` : ""}
            {people > 1 ? "al" : "Al"} entrar, todos ven tu boleta y tú la de los demás.
          </p>
          <QuinielaGroupJoin token={token} />
        </div>
      </section>
    </Marco>
  );
}
