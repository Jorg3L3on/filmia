import { Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { Caras } from "@/components/quinielas/Marco";
import type { GroupBallots } from "@/lib/quinielas/groups";
import { groupPicks, joinNames, type BallotCategory } from "@/lib/quinielas/view";

/** Categories shown before «Ver las demás». */
const A_LA_VISTA = 6;

type VotosProps = {
  category: BallotCategory;
  group: GroupBallots;
  winnerId: string | undefined;
};

const Voto = ({ category, group, winnerId }: VotosProps) => {
  const picks = groupPicks(category, group.ballots);
  const winner = winnerId ? category.nominees.find((nominee) => nominee.id === winnerId) : null;
  return (
    <li className="ex-tarjeta is-lisa qn-voto" data-ballot-category={category.id}>
      <h3>{category.label}</h3>
      {winner ? (
        <p>
          Ganó {winner.name}
          {picks.some((pick) => pick.nominee.id === winnerId) ? "." : ". Nadie le atinó."}
        </p>
      ) : null}
      {picks.length > 0 ? (
        <ul>
          {picks.map(({ nominee, voters }) => {
            const people = voters.map((index) => group.members[index]!);
            const hit = nominee.id === winnerId;
            return (
              <li key={nominee.id}>
                <span className="ex-poster">
                  <PosterImage name={nominee.name} posterPath={nominee.posterPath} ratio="fill" sizes="52px" tmdbSize="w185" />
                </span>
                <div>
                  <b>{nominee.name}</b>
                  <Caras people={people} />
                  <span className="is-quien">{joinNames(people.map((person) => (person.isYou ? "Tú" : person.name)))}</span>
                  {winnerId ? (
                    <span data-tono={hit ? "bien" : "mal"} className="inline-flex items-center gap-1">
                      <Trazo name={hit ? "ok" : "x"} size={15} />
                      {hit ? "Acierto" : "Fallo"}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
};

/**
 * «Las boletas» (FIL-I51-13, FIL-137): in each category, the posters the group chose and who chose
 * them. Being in the group means sharing your ballot with it (Jorge), so it shows at any time; once a
 * category has a winner, each pick is a hit or a miss. The ones nobody voted yet are one line.
 */
export const QuinielaGroupBallots = ({
  categories,
  group,
  winners,
}: {
  categories: BallotCategory[];
  group: GroupBallots;
  /** categoryId → winning nomineeId, for the categories announced so far. */
  winners: Readonly<Record<string, string>>;
}) => {
  const voted = categories.filter((category) => winners[category.id] || group.ballots.some((ballot) => ballot[category.id]));
  const empty = categories.length - voted.length;
  const draw = (category: BallotCategory) => <Voto key={category.id} category={category} group={group} winnerId={winners[category.id]} />;
  const rest = voted.slice(A_LA_VISTA);
  return (
    <div className="qn-votos" data-quiniela-group-ballots>
      {voted.length > 0 ? (
        <ol className="qn-votos" aria-label="Las boletas del grupo">
          {voted.slice(0, A_LA_VISTA).map(draw)}
        </ol>
      ) : null}
      {rest.length > 0 ? (
        <details className="qn-mas">
          <summary className="ex-vidrio ex-boton ex-toca">{rest.length === 1 ? "Ver 1 categoría más" : `Ver ${rest.length} categorías más`}</summary>
          <ol className="qn-votos" aria-label="Más boletas del grupo">
            {rest.map(draw)}
          </ol>
        </details>
      ) : null}
      {empty > 0 ? (
        <p className="qn-nota" data-quiniela-empty>
          {voted.length === 0
            ? "Nadie ha votado todavía. Aquí verán qué eligió cada quien."
            : empty === 1
              ? "Falta 1 categoría sin votos del grupo."
              : `Faltan ${empty} categorías sin votos del grupo.`}
        </p>
      ) : null}
    </div>
  );
};
