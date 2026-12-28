import Link from "next/link";
import type { CSSProperties } from "react";
import { PosterImage } from "@/components/PosterImage";
import { Cabeza } from "@/components/quinielas/Marco";
import { QuinielaGroupTable } from "@/components/quinielas/QuinielaGroupTable";
import { QuinielaLiveRefresh } from "@/components/quinielas/QuinielaLiveRefresh";
import { ShareButton } from "@/components/share/ShareButton";
import type { GroupStanding, GroupSummary } from "@/lib/quinielas/groups";
import type { CeremonyInfo } from "@/lib/quinielas/hub-core";
import type { NightSummary } from "@/lib/quinielas/view";

/**
 * La noche de una entrega (FIL-I51-4, FIL-137): the hits in gold, the last categories announced with
 * the winner's poster, what is next with your vote, and your groups. When every category has a winner
 * it becomes the final result with its image to share.
 */
export const QuinielaNight = ({
  ceremony,
  night,
  groups,
}: {
  ceremony: CeremonyInfo;
  night: NightSummary;
  groups: { group: GroupSummary; standings: GroupStanding[] }[];
}) => {
  const live = night.announced > 0 && !night.finished;
  const base = `/extras/quinielas/${ceremony.id}`;
  const lower = `${ceremony.title.charAt(0).toLowerCase()}${ceremony.title.slice(1)}`;
  const count = (kind: string) => night.marks.filter((mark) => mark === kind).length;
  const marksLabel =
    night.announced === 0
      ? `${night.total} categorías por anunciar`
      : `${night.announced} categorías anunciadas: ${night.hits} aciertos, ${count("n")} fallos y ${count("o")} sin voto; ${night.remaining} por anunciar`;
  return (
    <div className="contents" data-quiniela-night={night.finished ? "final" : live ? "live" : "waiting"}>
      {night.finished ? null : <QuinielaLiveRefresh />}
      <Cabeza
        href="/extras/quinielas"
        volver="Volver a las quinielas"
        titulo={night.finished ? "Tu resultado" : ceremony.night}
        sub={live ? <span className="qn-vivo">En vivo</span> : `${ceremony.awardName} ${ceremony.year}`}
      />

      <section className="ex-tarjeta" aria-label="Tus aciertos">
        <div className="qn-marcador" aria-live="polite">
          {night.announced === 0 ? (
            <>
              <h2 className="ex-sf">Ya empezó la ceremonia</h2>
              <p>Tus aciertos aparecen aquí en cuanto se anuncia cada categoría.</p>
            </>
          ) : (
            <>
              <p className="ex-grandota is-oro" data-quiniela-hits>
                {night.hits}
              </p>
              <p>
                {night.hits === 1 ? "acierto" : "aciertos"} de {night.finished ? night.total : night.announced}
                {night.finished ? "" : night.remaining === 1 ? ". Falta 1 categoría." : `. Faltan ${night.remaining}.`}
              </p>
            </>
          )}
          <div className="qn-marcas" role="img" aria-label={marksLabel} style={{ "--n": Math.ceil(night.total / 2) } as CSSProperties}>
            {night.marks.map((mark, index) => (
              <i key={index} className="ex-boleto" data-mark={mark} />
            ))}
          </div>
        </div>
      </section>

      {night.latest.length > 0 || night.next ? (
        <section className="qn-parte" aria-label="Lo último">
          <h2 className="ex-sf">{night.latest.length > 0 ? "Lo último" : "Lo que sigue"}</h2>
          <div className="ex-tarjeta is-lisa" style={{ padding: "4px 16px" }}>
            {night.latest.map(({ category, winner, pick, hit }) => (
              <div key={category.id} className="qn-suceso" data-latest={category.id}>
                <span className="ex-poster">
                  <PosterImage name={winner?.name ?? category.short} posterPath={winner?.posterPath} tmdbSize="w185" sizes="60px" ratio="fill" />
                </span>
                <div>
                  <p>{category.label}</p>
                  <b>Ganó {winner?.name ?? "otra nominada"}</b>
                  <p className="is-tuyo" data-tono={hit ? "bien" : pick ? "mal" : undefined}>
                    {hit ? "Le atinaste." : pick ? `Tú dijiste ${pick.name}.` : "No votaste."}
                  </p>
                </div>
              </div>
            ))}
            {night.next ? (
              <div className="qn-suceso">
                {night.next.pick ? (
                  <span className="ex-poster">
                    <PosterImage name={night.next.pick.name} posterPath={night.next.pick.posterPath} tmdbSize="w185" sizes="60px" ratio="fill" />
                  </span>
                ) : (
                  <span className="ex-hueco" style={{ width: 60, height: 90, flex: "none" }} aria-hidden="true" />
                )}
                <div>
                  <p>Por anunciar</p>
                  <b>{night.next.category.label}</b>
                  <p className="is-tuyo">{night.next.pick ? `Tu voto: ${night.next.pick.name}.` : "No votaste."}</p>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {groups.map(({ group, standings }) => (
        <section key={group.id} className="qn-parte" aria-label={group.name}>
          <div className="ex-titulo">
            <h2 className="ex-sf">{group.name}</h2>
            <Link href={`/extras/quinielas/grupo/${group.id}`} className="qn-callado">
              Ver boletas
            </Link>
          </div>
          <div className="ex-tarjeta is-lisa qn-cuerpo">
            <QuinielaGroupTable standings={standings} total={night.total} announced={night.announced} />
          </div>
        </section>
      ))}

      <div className="qn-botones">
        <ShareButton
          path={base}
          imagePath={`${base}/${night.announced > 0 ? "resultado/imagen" : "imagen"}`}
          fileName={`quiniela-${ceremony.id}.png`}
          title={`Mi ${lower}`}
          text={night.finished ? `Acerté ${night.hits} de ${night.total} en la ${lower}.` : `Voy ${night.hits} de ${night.announced} en la ${lower}.`}
          className="ex-cristal ex-boton ex-toca"
        >
          Compartir
        </ShareButton>
        <Link href={`${base}/boleta`} className="ex-vidrio ex-boton ex-toca">
          Mi boleta
        </Link>
      </div>
    </div>
  );
};
