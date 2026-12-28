import Link from "next/link";
import { notFound } from "next/navigation";
import { NavLabel } from "@/components/NavOriginTracker";
import { Cabeza, Marco } from "@/components/quinielas/Marco";
import { QuinielaGroupInvite, QuinielaGroupLeave } from "@/components/quinielas/QuinielaGroupControls";
import { QuinielaGroupBallots } from "@/components/quinielas/QuinielaGroupBallots";
import { QuinielaGroupTable } from "@/components/quinielas/QuinielaGroupTable";
import { loadCategories } from "@/lib/quinielas/ballot-load";
import { getCeremony } from "@/lib/quinielas/ceremonies";
import { getGroupForMember, groupBallots, groupStandings, ownerGroupLink } from "@/lib/quinielas/groups";
import { ceremonyInfo, ceremonyPath } from "@/lib/quinielas/hub-core";
import { getSeason, getWinners, winnerIds } from "@/lib/quinielas/store";
import { ballotPosters } from "@/lib/quinielas/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu grupo" } as const;

type GroupPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> };

/**
 * One quiniela group (FIL-I51-3): its table, everyone's ballot (FIL-I51-13) and the link for its
 * owner. Members only: 404 otherwise.
 */
export default async function GrupoPage({ params, searchParams }: GroupPageProps) {
  const userId = await requireUserId();
  const [{ id }, { nuevo }] = await Promise.all([params, searchParams]);
  const group = await getGroupForMember(id, userId);
  const file = group ? getCeremony(group.ceremonyId) : null;
  if (!group || !file) {
    notFound();
  }
  const ceremony = ceremonyInfo(file);
  const owner = group.ownerId === userId;
  const [standings, ballots, categories, winners, link, season] = await Promise.all([
    groupStandings(group, userId),
    groupBallots(group, userId),
    loadCategories(file.id),
    getWinners(file.id),
    owner ? ownerGroupLink(group.id, userId) : null,
    getSeason(file.id),
  ]);
  const announced = Object.keys(winners).length;
  const total = file.categories.length;
  const voted = standings.find((member) => member.isYou)?.voted ?? 0;
  const base = ceremonyPath(file.id);
  const next =
    season.phase === "pronto"
      ? { href: base, label: "Ver las nominadas" }
      : season.phase === "cerrada"
        ? { href: base, label: announced >= total ? "Ver mi resultado" : "Ver mis aciertos" }
        : voted >= total
          ? { href: `${base}/boleta`, label: "Ver mi boleta" }
          : { href: base, label: voted === 0 ? "Votar" : "Seguir votando" };
  // A new group is for inviting; one with company, for voting.
  const inviteFirst = Boolean(link) && (Boolean(nuevo) || standings.length < 2);
  const invite =
    owner && link ? (
      <section className={inviteFirst ? "ex-tarjeta" : "ex-tarjeta is-lisa"} aria-labelledby="invitar">
        <div className="qn-cuerpo">
          <div>
            <h2 id="invitar" className="ex-sf">
              {nuevo ? "Listo, ahora invita" : "Invita a alguien"}
            </h2>
            <p className="qn-dice mt-1">Quien tenga el enlace puede entrar al grupo.</p>
          </div>
          <QuinielaGroupInvite
            groupId={group.id}
            path={link}
            groupName={group.name}
            ceremonyId={file.id}
            ceremonyTitle={ceremony.title}
            withBallot={voted > 0 && season.phase !== "pronto"}
          />
        </div>
      </section>
    ) : null;

  return (
    <Marco fondo={ballotPosters(categories ?? [], 1)[0]}>
      <NavLabel label={group.name} />
      <Cabeza href={`${base}/grupos`} volver="Volver a tus grupos" titulo={group.name} sub={`${ceremony.awardName} ${ceremony.year}`} />

      {inviteFirst ? invite : null}

      <section className={inviteFirst ? "ex-tarjeta is-lisa" : "ex-tarjeta"} aria-labelledby="tabla">
        <div className="qn-cuerpo">
          <div className="ex-titulo" style={{ marginBottom: 0 }}>
            <h2 id="tabla" className="ex-sf">
              {announced > 0 ? "Aciertos" : "Cómo van"}
            </h2>
            <p className="ex-num">{announced > 0 ? `${announced} de ${total} anunciadas` : "Categorías votadas"}</p>
          </div>
          <QuinielaGroupTable standings={standings} total={total} announced={announced} />
          <div className="qn-botones">
            <Link href={next.href} className="ex-cristal ex-boton ex-toca" data-quiniela-next>
              {next.label}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="boletas" className="qn-parte">
        <h2 id="boletas" className="ex-sf">
          Las boletas
        </h2>
        <QuinielaGroupBallots categories={categories ?? []} group={ballots} winners={winnerIds(winners)} />
      </section>

      {inviteFirst ? null : invite}
      <QuinielaGroupLeave groupId={group.id} owner={owner} />
    </Marco>
  );
}
