import Link from "next/link";
import { PosterImage } from "@/components/PosterImage";
import { Cabeza } from "@/components/quinielas/Marco";
import { ceremonyPath, type CeremonyInfo } from "@/lib/quinielas/hub-core";
import { dayLabel, daysUntil, soonState, type BallotCategory } from "@/lib/quinielas/view";

const TITULO = { proxima: "Abre con las nominaciones", nominadas: "Ya hay nominadas", pasada: "Esta boleta ya no abre" } as const;

/** A ceremony whose ballot is not open (FIL-I51-2, FIL-137): the days left and, once they are out, its nominees. */
export const QuinielaSoon = ({
  ceremony,
  dates,
  today,
  categories,
}: {
  ceremony: CeremonyInfo;
  dates: { nominationsOn: string; ceremonyOn: string };
  today: string;
  categories: BallotCategory[];
}) => {
  const state = soonState(dates, today);
  const days = daysUntil(today, state === "proxima" ? dates.nominationsOn : dates.ceremonyOn);
  return (
    <div className="contents" data-quiniela-soon={state}>
      <Cabeza href="/extras/quinielas" volver="Volver a las quinielas" titulo={`${ceremony.awardName} ${ceremony.year}`} sub="Quiniela de premios" />
      <section className="ex-tarjeta" aria-labelledby="quiniela-espera">
        <div className="qn-cuerpo">
          <div className="qn-entrega">
            <div>
              <h2 id="quiniela-espera" className="ex-sf">
                {TITULO[state]}
              </h2>
              <p>
                {state === "proxima"
                  ? `Salen el ${dayLabel(dates.nominationsOn)}. Ese día podrás elegir quién gana cada categoría.`
                  : state === "nominadas"
                    ? `La boleta abre pronto. Podrás votar hasta que empiece la ceremonia, el ${dayLabel(dates.ceremonyOn)}.`
                    : `La ceremonia fue el ${dayLabel(dates.ceremonyOn)} de ${dates.ceremonyOn.slice(0, 4)}.`}
              </p>
            </div>
            {days > 0 ? (
              <div className="qn-dias">
                <span className="ex-grandota is-oro">{days}</span>
                <p>{days === 1 ? "día" : "días"}</p>
              </div>
            ) : null}
          </div>
          {state === "pasada" ? null : (
            <div className="qn-botones">
              <Link href={`${ceremonyPath(ceremony.id)}/grupos`} className="ex-cristal ex-boton ex-toca">
                Arma tu grupo
              </Link>
            </div>
          )}
        </div>
      </section>
      {state === "proxima"
        ? null
        : categories.map((category) => (
            <section key={category.id} className="qn-parte" aria-label={category.label}>
              <h2 className="ex-sf">{category.label}</h2>
              <ul className="qn-riel">
                {category.nominees.map((nominee) => (
                  <li key={nominee.id} className="qn-pieza">
                    <span className="qn-cartel">
                      <span className="ex-poster">
                        <PosterImage name={nominee.name} posterPath={nominee.posterPath} ratio="fill" sizes="96px" tmdbSize="w342" />
                      </span>
                    </span>
                    <span className="qn-pieza-texto" lang="es">
                      <b>{nominee.name}</b>
                      {nominee.detail ? <span>{nominee.detail}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
    </div>
  );
};
