import Link from "next/link";
import { Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { QUINIELAS_PATH } from "@/lib/juegos/core";
import type { Temporada } from "@/lib/juegos/portada";
import { AWARDS, type AwardId } from "@/lib/quinielas/awards";

/** Ver juntos, right under the dailies (FIL-I88-2, FIL-104): one tap opens the room flow. */
export const VerJuntos = ({ posters }: { posters: string[] }) => (
  <section className="ex-tarjeta ex-juntos" aria-labelledby="ex-juntos" data-tinte="juntos">
    <div className="ex-juntos-pila" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span key={index} className="ex-poster">
          {posters[index] ? <PosterImage name="" posterPath={posters[index]} ratio="fill" sizes="84px" tmdbSize="w185" /> : null}
        </span>
      ))}
      <span className="ex-juntos-ok">
        <Trazo name="ok" size={21} />
      </span>
    </div>
    <div className="ex-juntos-texto">
      <h2 id="ex-juntos" className="ex-sf">
        Ver juntos
      </h2>
      <p>Invita con un enlace y deslicen sí o no hasta coincidir.</p>
      <Link href="/ver-juntos" data-ver-juntos-entry="extras" className="ex-cristal ex-boton is-chico ex-toca">
        Crear una sala
      </Link>
    </div>
  </section>
);

const fecha = (day: string) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** The quiniela in season, with the days left to the night. It only asks for the ballot once it is open. */
export const EnTemporada = ({ temporada, abierta }: { temporada: Temporada; abierta: boolean }) => {
  const award = AWARDS[temporada.id.split("-")[0] as AwardId];
  const { daysLeft } = temporada;
  return (
    <Link href={QUINIELAS_PATH} className="ex-tarjeta ex-temporada ex-toca" data-tinte="temporada" data-juego="quiniela">
      <div>
        <p className="is-rotulo">De temporada</p>
        <h2 className="ex-sf">{award ? `${award.name} ${temporada.year}` : "Quinielas de premios"}</h2>
        <p>
          {daysLeft > 0 && !abierta
            ? `La boleta abre con las nominaciones. La ceremonia es el ${fecha(temporada.ceremonyOn)}.`
            : daysLeft > 0
            ? `Llena tu boleta y sigue tus aciertos en vivo el ${fecha(temporada.ceremonyOn)}.`
            : daysLeft === 0
              ? "Es hoy. Sigue tus aciertos en vivo."
              : "Ya hay ganadores. Mira cómo te fue."}
        </p>
      </div>
      {daysLeft > 0 ? (
        <div className="ex-temporada-dias">
          <span className="ex-grandota is-oro">{daysLeft}</span>
          <p>{daysLeft === 1 ? "día" : "días"}</p>
        </div>
      ) : null}
    </Link>
  );
};
