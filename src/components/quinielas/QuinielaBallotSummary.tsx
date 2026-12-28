import Link from "next/link";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { Avance, Cabeza } from "@/components/quinielas/Marco";
import { ShareButton } from "@/components/share/ShareButton";
import type { CeremonyInfo } from "@/lib/quinielas/hub-core";
import { ballotRows, ballotSections, missingCategories, votedCount, type BallotCategory } from "@/lib/quinielas/view";

type QuinielaBallotSummaryProps = {
  ceremony: CeremonyInfo;
  categories: BallotCategory[];
  votes: Record<string, string>;
  /** categoryId → winning nomineeId, once the ballot closed. */
  winners: Readonly<Record<string, string>>;
  open: boolean;
  /** «domingo 10 de marzo, 5:00 p.m.» */
  closesLabel: string;
};

/**
 * «Tu boleta» (FIL-I51-2, FIL-137): your picks as a wall of posters, each one a link back to vote while
 * the ballot is open, and the image to share. Closed, it is read-only.
 */
export const QuinielaBallotSummary = ({ ceremony, categories, votes, winners, open, closesLabel }: QuinielaBallotSummaryProps) => {
  const base = `/extras/quinielas/${ceremony.id}`;
  const rows = ballotRows(categories, votes);
  const voted = votedCount(categories, votes);
  const sections = ballotSections(categories, votes);
  const missing = missingCategories(categories, votes);
  const announced = categories.filter((category) => winners[category.id]).length;
  const hits = categories.filter((category) => winners[category.id] && winners[category.id] === votes[category.id]).length;
  const parts = sections.split
    ? [
        { id: "cine", title: "Cine", data: sections.cine, rows: rows.filter(({ category }) => !category.tv) },
        { id: "tv", title: "Televisión", data: sections.tv, rows: rows.filter(({ category }) => category.tv) },
      ]
    : [{ id: "todo", title: "Tus votos", data: { total: categories.length, voted }, rows }];
  const lower = `${ceremony.title.charAt(0).toLowerCase()}${ceremony.title.slice(1)}`;
  return (
    <div className="contents" data-quiniela-summary>
      <Cabeza href={base} volver={open ? "Volver a votar" : `Volver a ${ceremony.night.toLowerCase()}`} titulo="Tu boleta" sub={`${ceremony.awardName} ${ceremony.year}`} />

      <section className="ex-tarjeta" aria-label="Cómo va tu boleta">
        <div className="qn-cuerpo">
          <div className="qn-entrega">
            <div>
              <h2 className="ex-sf">
                {announced > 0 ? "Tus aciertos" : missing.length === 0 ? "Votaste todas" : open ? (missing.length === 1 ? "Te falta 1 categoría" : `Te faltan ${missing.length} categorías`) : "La boleta ya cerró"}
              </h2>
              <p>{open ? `Puedes cambiar tus votos hasta el ${closesLabel}` : announced === 0 ? "Ya empezó la ceremonia: tus votos no cambian." : announced < categories.length ? `Van ${announced} de ${categories.length} categorías anunciadas.` : "Ya se anunciaron todas las categorías."}</p>
            </div>
            <div className="qn-dias" data-quiniela-count>
              <span className={announced > 0 ? "ex-grandota is-oro" : "ex-grandota"}>{announced > 0 ? hits : voted}</span>
              <p>de {announced > 0 ? announced : categories.length}</p>
            </div>
          </div>
          {announced > 0 ? <Avance value={hits} total={announced} tono="puntos" /> : <Avance value={voted} total={categories.length} />}
          <div className="qn-botones">
            {open && missing.length > 0 ? (
              <Link href={`${base}?c=${missing[0]!.id}`} className="ex-cristal ex-boton ex-toca" data-quiniela-missing>
                {voted === 0 ? "Empezar a votar" : "Votar las que faltan"}
              </Link>
            ) : (
              <ShareButton
                path={base}
                imagePath={`${base}/imagen`}
                fileName={`quiniela-${ceremony.id}.png`}
                title={`Mi ${lower}`}
                text={`Así va mi ${lower}. ¿Y la tuya?`}
                className="ex-cristal ex-boton ex-toca"
              >
                Compartir
              </ShareButton>
            )}
            <Link href={`${base}/grupos`} className="ex-vidrio ex-boton ex-toca">
              Retar
            </Link>
          </div>
        </div>
      </section>

      {parts.map((part) => (
        <section key={part.id} className="qn-parte" aria-labelledby={`boleta-${part.id}`} data-quiniela-part={part.id}>
          <div className="ex-titulo">
            <h2 id={`boleta-${part.id}`} className="ex-sf">
              {part.title}
            </h2>
            <p className="ex-num">
              {part.data.voted} de {part.data.total}
            </p>
          </div>
          <ol className="qn-muro">
            {part.rows.map(({ category, pick }) => {
              const winner = winners[category.id] ? category.nominees.find((nominee) => nominee.id === winners[category.id]) : null;
              const hit = winner != null && winner.id === pick?.id;
              const body = (
                <>
                  {pick ? (
                    <span className="qn-cartel">
                      <span className="ex-poster">
                        <PosterImage name={pick.name} posterPath={pick.posterPath} tmdbSize="w342" sizes="(max-width: 480px) 30vw, 140px" ratio="fill" />
                      </span>
                      {winner ? (
                        <span className="qn-palomita" data-tono={hit ? "bien" : "mal"} aria-hidden="true">
                          <Trazo name={hit ? "ok" : "x"} size={18} />
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="qn-cartel ex-hueco">{open ? <Trazo name="plus" size={26} /> : null}</span>
                  )}
                  <span className="qn-pieza-texto" lang="es">
                    <span>{category.short}</span>
                    <b>{pick ? pick.name : open ? "Votar" : "Sin voto"}</b>
                    {winner ? <span>{hit ? "Acertaste" : `Ganó ${winner.name}`}</span> : null}
                  </span>
                </>
              );
              return (
                <li key={category.id} data-row={category.id}>
                  {open ? (
                    <Link href={`${base}?c=${category.id}`} className="qn-pieza ex-toca" aria-label={`${category.label}: ${pick ? pick.name : "sin voto"}. Cambiar`}>
                      {body}
                    </Link>
                  ) : (
                    <div className="qn-pieza">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {open && missing.length > 0 && voted > 0 ? (
        <ShareButton
          path={base}
          imagePath={`${base}/imagen`}
          fileName={`quiniela-${ceremony.id}.png`}
          title={`Mi ${lower}`}
          text={`Así va mi ${lower}. ¿Y la tuya?`}
          className="ex-vidrio ex-boton ex-toca"
        >
          Compartir cómo va
        </ShareButton>
      ) : null}
    </div>
  );
};
