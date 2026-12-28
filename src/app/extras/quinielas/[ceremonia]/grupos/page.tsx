import Link from "next/link";
import { notFound } from "next/navigation";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { NavLabel } from "@/components/NavOriginTracker";
import { Abanico, Avance, Cabeza, Caras, Marco } from "@/components/quinielas/Marco";
import { QuinielaGroupCreate } from "@/components/quinielas/QuinielaGroupControls";
import { personFirstName } from "@/lib/person-avatar";
import { getCeremony } from "@/lib/quinielas/ceremonies";
import { groupStandings, listMyGroups, type GroupStanding, type GroupSummary } from "@/lib/quinielas/groups";
import { ceremonyInfo, ceremonyPath } from "@/lib/quinielas/hub-core";
import { getSeason, getWinners } from "@/lib/quinielas/store";
import { ballotPosters, toBallotCategories } from "@/lib/quinielas/view";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tus grupos" } as const;

/** One group: who is in it and how it goes for you. */
const Grupo = ({ group, standings, total, announced }: { group: GroupSummary; standings: GroupStanding[]; total: number; announced: number }) => {
  const you = standings.find((member) => member.isYou);
  const best = Math.max(0, ...standings.map((member) => member.hits));
  const alone = standings.length < 2;
  const how = alone
    ? "Solo estás tú. Invita a alguien."
    : announced === 0
      ? `${standings.length} personas. Llevas ${you?.voted ?? 0} de ${total}.`
      : you && you.hits === best && best > 0
        ? `Vas ganando con ${you.hits} ${you.hits === 1 ? "acierto" : "aciertos"}.`
        : `Llevas ${you?.hits ?? 0} de ${announced}. Quien va ganando, ${best}.`;
  return (
    <li>
      <Link href={`/extras/quinielas/grupo/${group.id}`} className="ex-tarjeta qn-grupo ex-toca" data-quiniela-group={group.id}>
        <div>
          <h3 className="ex-sf">{group.name}</h3>
          <p className="qn-grupo-gente ex-num">
            <Caras people={standings} />
            <span>{how}</span>
          </p>
          {announced === 0 ? <Avance value={you?.voted ?? 0} total={total} /> : null}
        </div>
        <Trazo name="sig" size={20} />
      </Link>
    </li>
  );
};

/** Your groups for this ceremony (FIL-I51-3, FIL-137) and a new one. No public table. */
export default async function GruposPage({ params }: { params: Promise<{ ceremonia: string }> }) {
  const user = await requireUser();
  const file = getCeremony((await params).ceremonia);
  if (!file) {
    notFound();
  }
  const ceremony = ceremonyInfo(file);
  const [groups, season, winners] = await Promise.all([listMyGroups(user.id, file.id), getSeason(file.id), getWinners(file.id)]);
  const tables = await Promise.all(groups.map(async (group) => ({ group, standings: await groupStandings(group, user.id) })));
  const posters = ballotPosters(toBallotCategories(file));
  const base = ceremonyPath(file.id);
  const open = season.phase !== "pronto";
  return (
    <Marco fondo={posters[0]}>
      <NavLabel label="Tus grupos" />
      <Cabeza
        href={open ? `${base}/boleta` : base}
        volver={open ? "Volver a tu boleta" : `Volver a ${ceremony.awardName}`}
        titulo={groups.length > 0 ? "Tus grupos" : "Reta a alguien"}
        sub={`${ceremony.awardName} ${ceremony.year}`}
      />
      {groups.length > 0 ? (
        <ul className="flex flex-col gap-3" aria-label="Tus grupos">
          {tables.map(({ group, standings }) => (
            <Grupo key={group.id} group={group} standings={standings} total={file.categories.length} announced={Object.keys(winners).length} />
          ))}
        </ul>
      ) : (
        <p className="qn-dice">Haz un grupo y manda el enlace. Todos ven las boletas y quién atina más.</p>
      )}
      <QuinielaGroupCreate ceremonyId={file.id} ownerFirstName={personFirstName(user.name)} another={groups.length > 0} />
      {/* Under the form: the phone's keyboard covers the lower half while one types the name. */}
      {groups.length === 0 ? <Abanico posters={posters} /> : null}
    </Marco>
  );
}
