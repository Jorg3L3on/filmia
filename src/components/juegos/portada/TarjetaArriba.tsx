import Link from "next/link";
import type { ReactNode } from "react";
import { JugadaCuadricula, JugadaDetalle, JugadaLinea, JugadaMayor, JugadaReparto } from "@/components/juegos/portada/Jugadas";
import { Boletos, Trazo } from "@/components/juegos/portada/Trazos";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { ahoraBoton, type Ahora, type AhoraBoton } from "@/lib/juegos/portada-ahora";
import { MAYOR_PATH } from "@/lib/juegos/mayor/core";
import type { DiariaPortada } from "@/lib/juegos/portada-diarias";
import { expiresLine } from "@/lib/juegos/retos/core";

export type Racha = { played: number; total: number; days: number };

export const diasLabel = (days: number) => (days === 1 ? "1 día de racha" : `${days} días seguidos`);

/** The game on top, with its first move. When its round could not be read it still opens the game. */
const Jugada = ({ diaria, day }: { diaria: DiariaPortada; day: string }) => {
  const { vista, posters: _posters, ...datos } = diaria;
  void _posters;
  // Another daily on top is another card: its move does not carry over.
  const key = `${diaria.id}:${day}`;
  if (vista && !vista.view.finished) {
    switch (vista.id) {
      case "mayor":
        return <JugadaMayor key={key} diaria={datos} day={day} view={vista.view} />;
      case "linea":
        return <JugadaLinea key={key} diaria={datos} day={day} view={vista.view} />;
      case "detalle":
        return <JugadaDetalle key={key} diaria={datos} day={day} view={vista.view} />;
      case "reparto":
        return <JugadaReparto key={key} diaria={datos} day={day} view={vista.view} />;
      case "cuadricula":
        return <JugadaCuadricula key={key} diaria={datos} view={vista.view} />;
    }
  }
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="jugada" data-juego={diaria.id} data-sin-ronda="">
      <div className="ex-arte" style={{ display: "grid", minHeight: 270 }} aria-hidden="true">
        {diaria.id === "cuadricula" ? (
          <div className="ex-rejilla is-vacia">
            {Array.from({ length: 9 }, (_, index) => (
              <span key={index} className="ex-hueco" />
            ))}
          </div>
        ) : (
          <span className="ex-grandota ex-sin-ronda">?</span>
        )}
      </div>
      <div className="ex-pie">
        <div className="ex-pie-dice">
          <p>{diaria.line}</p>
          <h2 id="ex-hoy" className="ex-sf">
            {diaria.name}
          </h2>
        </div>
        <div className="ex-pie-accion">
          <Link href={diaria.href} className="ex-cristal ex-boton ex-toca" data-extras="seguir">
            Jugar
            <Trazo name="sig" size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
};

const Reto = ({ retos, boton, posters, now }: { retos: Extract<Ahora, { kind: "reto" }>["retos"]; boton: AhoraBoton; posters: string[]; now: Date }) => {
  const [first, ...rest] = retos;
  const more = rest.length === 0 ? "" : rest.length === 1 ? ", y hay 1 reto más" : `, y hay ${rest.length} retos más`;
  return (
    <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="reto">
      <div className="ex-reto-arte" aria-hidden="true">
        {posters.map((posterPath) => (
          <span key={posterPath} className="ex-poster">
            <PosterImage name="" posterPath={posterPath} ratio="fill" sizes="146px" priority />
          </span>
        ))}
        <i className="ex-raya" />
        <span className="ex-reto-inicial ex-sf">{first!.initial}</span>
      </div>
      <div className="ex-reto-pie">
        <h2 id="ex-hoy" className="ex-sf">
          {first!.fromName} te retó
        </h2>
        <p className="ex-num">
          {first!.line}. {expiresLine(first!.expiresAt, now)}
          {more}.
        </p>
        <Link href={boton.href} className="ex-cristal ex-boton ex-toca" data-extras="seguir">
          {boton.label}
        </Link>
      </div>
    </section>
  );
};

const Cerrado = ({ diarias, racha, countdown, boton }: { diarias: DiariaPortada[]; racha: Racha; countdown: string; boton: AhoraBoton | null }) => (
  <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="cerrado">
    <div className="ex-cerrado">
      <div className="ex-cerrado-cabeza">
        <p className="ex-grandota" aria-hidden="true">
          {racha.days}
        </p>
        <div>
          <h2 id="ex-hoy" className="ex-sf">
            Ya jugaste todas
          </h2>
          <p className="ex-num">
            {diasLabel(racha.days)}. Las nuevas llegan en {countdown}.
          </p>
        </div>
      </div>
      <ul>
        {diarias.map((diaria) => (
          <li key={diaria.id}>
            <Link href={diaria.href} className="ex-toca">
              <span>{diaria.name}</span>
              <span className="ex-boleto ex-sello ex-num">
                {diaria.score} de {diaria.total}
              </span>
              <Trazo name="sig" size={16} />
            </Link>
          </li>
        ))}
      </ul>
      {boton ? (
        <Link href={boton.href} className="ex-cristal ex-boton ex-toca" data-extras="seguir">
          {boton.label}
        </Link>
      ) : null}
    </div>
  </section>
);

/** A day without rounds: it says so and offers the game that never needs one (FIL-142). */
const SinRondas = ({ countdown }: { countdown: string }) => (
  <section aria-labelledby="ex-hoy" className="ex-juego" data-extras="sin-rondas">
    <div className="ex-cerrado">
      <div className="ex-cerrado-cabeza">
        <div>
          <h2 id="ex-hoy" className="ex-sf">
            Hoy no hay diarias
          </h2>
          <p className="ex-num">No hay suficientes películas conocidas para armarlas. Las de mañana llegan en {countdown}.</p>
        </div>
      </div>
      <Link href={MAYOR_PATH} className="ex-cristal ex-boton ex-toca" data-extras="seguir">
        Jugar racha libre
      </Link>
    </div>
  </section>
);

/** The stub: the streak is always in sight, and before the first one the card asks for it instead of showing a zero. */
const Talon = ({ racha }: { racha: Racha }) => (
  <div className="ex-talon" data-extras="talon">
    <div className="ex-talon-racha">
      {racha.days > 0 ? (
        <p className="ex-grandota" data-largo={racha.days > 99 ? "" : undefined}>
          {racha.days}
        </p>
      ) : null}
      <div>
        <p className="ex-sf">{racha.days === 0 ? "Empieza tu racha" : racha.days === 1 ? "día de racha" : "días seguidos"}</p>
        <p>{racha.played > 0 ? "La de hoy ya cuenta." : racha.days === 0 ? "Juega una diaria hoy." : "Juega una hoy para que siga."}</p>
      </div>
    </div>
    <div className="ex-talon-hoy">
      <Boletos played={racha.played} total={racha.total} grandes />
      <p className="ex-num">
        Hoy, {racha.played} de {racha.total}
      </p>
    </div>
  </div>
);

/** What tints the big card. */
export const tinteDe = (ahora: Ahora) => (ahora.kind === "reto" || ahora.kind === "cerrado" ? ahora.kind : (ahora.diaria?.id ?? "cerrado"));

/**
 * The big card of Extras (FIL-104): a reto waiting, today's daily to play right there, or the day
 * already closed with its scores; the streak on its stub from tablet up (on a phone it is in the header).
 */
export const TarjetaArriba = ({
  ahora,
  diarias,
  racha,
  day,
  countdown,
  retoPosters,
  now,
}: {
  ahora: Ahora;
  diarias: DiariaPortada[];
  racha: Racha;
  day: string;
  countdown: string;
  retoPosters: string[];
  now: Date;
}) => {
  const boton = ahoraBoton(ahora);
  let juego: ReactNode = null;
  if (ahora.kind === "reto") juego = <Reto retos={ahora.retos} boton={boton!} posters={retoPosters} now={now} />;
  else if (diarias.length === 0) juego = <SinRondas countdown={countdown} />;
  else if (ahora.kind === "cerrado") juego = <Cerrado diarias={diarias} racha={racha} countdown={countdown} boton={boton} />;
  else {
    const diaria = diarias.find((item) => item.id === ahora.diaria?.id);
    if (diaria) juego = <Jugada diaria={diaria} day={day} />;
  }
  if (!juego) return null;
  return (
    <div className="ex-grande-sombra">
      <div className={cn("ex-tarjeta ex-grande")} data-tinte={tinteDe(ahora)} data-extras="arriba" data-ahora={ahora.kind}>
        {juego}
        <Talon racha={racha} />
      </div>
    </div>
  );
};
