"use client";

import Link from "next/link";
import { useEffect, useReducer, useState } from "react";
import "@/components/juegos/juegos.css";
import "@/components/juegos/cristal.css";
import "@/components/juegos/a-poco-existe/a-poco-existe.css";
import { APocoExistePantalla } from "@/components/juegos/a-poco-existe/APocoExistePantalla";
import { APocoExisteTelefono } from "@/components/juegos/a-poco-existe/APocoExisteTelefono";
import {
  useCampoALaVista,
  useTeclado,
} from "@/components/juegos/sala/useTeclado";
import { Elenco } from "@/components/juegos/monstruitos/Monstruito";
import {
  advance,
  APE_MAX_SEATS,
  APE_MIN_SEATS,
  APE_PER_SEAT,
  apply,
  start,
  view,
  type ApeAction,
  type ApeFilm,
  type ApeSeat,
  type ApeState,
  type ApeTiming,
} from "@/lib/juegos/a-poco-existe/core";

/**
 * The trial of «¿A poco existe?» (FIL-106): the shared screen and every phone side by side, so one
 * person can play a whole game on a laptop. There is no room here: the game lives in this page's
 * memory, moved by the same pure functions the room will call, and nothing is saved.
 */

const NOMBRES = ["Ana", "Beto", "Caro", "Dani", "Eli", "Fer", "Gabo", "Hugo"];

const CORTOS: ApeTiming = {
  writeMs: 60_000,
  voteMs: 15_000,
  revealMs: 7_000,
  scoresMs: 10_000,
};

/** Made-up films to fill the table in one tap, so a trial does not mean typing sixteen of them. */
const EJEMPLOS: readonly [string, string][] = [
  [
    "El perro que heredó un banco",
    "Un chihuahua queda de dueño de un banco y el consejo lo quiere fuera.",
  ],
  [
    "La abuela contra los ovnis",
    "Una abuela de Zacatecas defiende su milpa de unos marcianos que quieren su receta de mole.",
  ],
  [
    "El último taquero de Marte",
    "El único taquero de una colonia en Marte se queda sin tortillas y cruza el planeta por ellas.",
  ],
  [
    "Mi suegra es un holograma",
    "Un ingeniero descubre que la suegra que lo regaña cada domingo es un programa de su esposa.",
  ],
  [
    "Operación Tamal",
    "Tres primos planean robarse la olla de tamales más grande del mundo en plena Candelaria.",
  ],
  [
    "El mariachi que no sabía cantar",
    "Un mariachi mudo gana un concurso de canto gracias a un loro escondido en el sombrero.",
  ],
  [
    "Doce pingüinos en Acapulco",
    "Un circo quiebra y deja doce pingüinos en un hotel de playa. El botones los adopta.",
  ],
  [
    "El portero que detuvo un meteorito",
    "Un portero de tercera división es el único que puede salvar al pueblo de una roca espacial.",
  ],
  [
    "Lunes para siempre",
    "Una oficinista despierta en lunes todos los días hasta que por fin contesta todos sus correos.",
  ],
  [
    "La quinceañera y el robot",
    "A una quinceañera le falla el chambelán y lo cambia por el robot aspiradora de su casa.",
  ],
  [
    "Detective Chilaquil",
    "Un cocinero resuelve crímenes probando la salsa de la escena. Nunca falla, pero siempre se enchila.",
  ],
  [
    "Un burro en la NASA",
    "Por un error de papeleo, un burro de Oaxaca queda inscrito como astronauta y nadie se anima a decirlo.",
  ],
  [
    "El fantasma del elevador cuatro",
    "Un fantasma se queda atorado en un elevador y aprende a convivir con los oficinistas.",
  ],
  [
    "La venganza del peluquero",
    "Un peluquero de barrio usa sus tijeras para humillar, corte a corte, a quien le robó el local.",
  ],
  [
    "Vacaciones en el Metro",
    "Una familia sin dinero para la playa pasa todo el verano viajando en el Metro como si fuera crucero.",
  ],
  [
    "El tren de las tres y nunca",
    "Un pueblo espera desde hace cuarenta años un tren que todos juran haber visto pasar.",
  ],
];

type Jugada =
  | { type: "abrir"; state: ApeState }
  | { type: "cerrar" }
  | { type: "reloj"; now: number }
  | { type: "jugar"; seatId: string; action: ApeAction; now: number };

const mover = (state: ApeState | null, jugada: Jugada): ApeState | null => {
  if (jugada.type === "abrir") return jugada.state;
  if (jugada.type === "cerrar" || !state) return null;
  return jugada.type === "reloj"
    ? advance(state, jugada.now)
    : apply(state, jugada.seatId, jugada.action, jugada.now);
};

const lugares = (count: number): ApeSeat[] =>
  NOMBRES.slice(0, count).map((name, index) => ({
    id: `lugar-${index + 1}`,
    name,
    critter: index,
    seat: index,
  }));

export const APocoExistePrueba = ({ films }: { films: readonly ApeFilm[] }) => {
  const medida = useTeclado();
  useCampoALaVista(medida);
  const [count, setCount] = useState(5);
  const [cortos, setCortos] = useState(true);
  const [state, dispatch] = useReducer(mover, null);
  const deadline = state?.deadline ?? null;

  // The room will call `advance` when it polls; here a small clock does it.
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(
      () => dispatch({ type: "reloj", now: Date.now() }),
      250,
    );
    return () => clearInterval(id);
  }, [deadline]);

  const abrir = () =>
    dispatch({
      type: "abrir",
      state: start(
        lugares(count),
        `prueba-${Date.now()}`,
        { films },
        cortos ? CORTOS : {},
      ),
    });

  const llenar = () => {
    if (!state) return;
    const now = Date.now();
    state.seats.forEach((seat, index) => {
      const sent = state.inventions[seat.id]?.length ?? 0;
      for (let n = sent; n < APE_PER_SEAT; n += 1) {
        const [title, plot] =
          EJEMPLOS[(index * APE_PER_SEAT + n) % EJEMPLOS.length]!;
        dispatch({
          type: "jugar",
          seatId: seat.id,
          action: { type: "invent", title, plot },
          now,
        });
      }
    });
  };

  return (
    <div
      className="jg ape-prueba cr"
      data-teclado={medida?.teclado ? "" : undefined}
      style={
        medida?.teclado
          ? { top: medida.corrido, bottom: "auto", height: medida.alto }
          : undefined
      }
    >
      <div className="ape-prueba-arriba">
        <span className="ape-prueba-sello">Prueba</span>
        <h1 className="jg-sf">¿A poco existe?</h1>
        <p>
          La pantalla de la sala y todos los teléfonos, juntos en una sola
          pantalla. Aquí nada se guarda.
        </p>
        <div className="ape-prueba-botones">
          {state?.phase === "write" ? (
            <button type="button" onClick={llenar}>
              Llenar los inventos que faltan
            </button>
          ) : null}
          {state ? (
            <button type="button" onClick={() => dispatch({ type: "cerrar" })}>
              Empezar de nuevo
            </button>
          ) : null}
          <Link href="/extras">Salir</Link>
        </div>
      </div>

      {!state ? (
        <div className="ape-prueba-montaje">
          <h2 className="jg-sf">Arma la mesa de prueba</h2>
          <p>
            Se juega de {APE_MIN_SEATS} a {APE_MAX_SEATS} personas. Aquí tú
            mueves todos los teléfonos.
          </p>
          <fieldset>
            <legend>¿Cuántos juegan?</legend>
            <div className="ape-prueba-botones">
              {Array.from(
                { length: APE_MAX_SEATS - APE_MIN_SEATS + 1 },
                (_, index) => index + APE_MIN_SEATS,
              ).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={count === option}
                  onClick={() => setCount(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Relojes</legend>
            <div className="ape-prueba-botones">
              <button
                type="button"
                aria-pressed={cortos}
                onClick={() => setCortos(true)}
              >
                Cortos, para probar
              </button>
              <button
                type="button"
                aria-pressed={!cortos}
                onClick={() => setCortos(false)}
              >
                Los de verdad
              </button>
            </div>
          </fieldset>
          <button type="button" className="cr-bt cr-ancho" onClick={abrir}>
            Abrir la mesa
          </button>
        </div>
      ) : (
        <div className="ape-prueba-mesa">
          <Elenco critters={state.seats.map((seat) => seat.critter)} />
          <section
            className="ape-prueba-tele"
            aria-label="La pantalla de la sala"
          >
            <span className="ape-prueba-etq">La pantalla de la sala</span>
            <div>
              <APocoExistePantalla
                view={view(state, { kind: "screen" })}
                sinElenco
              />
            </div>
          </section>
          <div className="ape-prueba-telefonos">
            {state.seats.map((seat) => {
              const mine = view(state, { kind: "seat", seatId: seat.id });
              return mine ? (
                <section
                  key={seat.id}
                  className="ape-prueba-telefono"
                  aria-label={`Teléfono de ${seat.name}`}
                >
                  <span className="ape-prueba-etq">
                    Teléfono de {seat.name}
                  </span>
                  <div>
                    <APocoExisteTelefono
                      view={mine}
                      send={(action) =>
                        dispatch({
                          type: "jugar",
                          seatId: seat.id,
                          action,
                          now: Date.now(),
                        })
                      }
                      sinElenco
                    />
                  </div>
                </section>
              ) : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
};
