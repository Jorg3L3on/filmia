"use client";

import { useEffect, useRef, useState } from "react";
import "@/components/juegos/juegos.css";
import "@/components/juegos/cristal.css";
import "@/components/juegos/a-poco-existe/a-poco-existe.css";
import {
  butaca,
  Elenco,
  Monstruito,
  type Gesto,
} from "@/components/juegos/monstruitos/Monstruito";
import {
  balance,
  Barra,
  genteDe,
  lugarDe,
  nombres,
  personas,
  puntos,
  reloj,
  useRestante,
  type Gente,
} from "@/components/juegos/a-poco-existe/piezas";
import { useBorrador } from "@/components/juegos/sala/useBorrador";
import {
  APE_PLOT_MAX,
  APE_TITLE_MAX,
  cleanInvention,
  type ApeAction,
  type ApeCardFace,
  type ApeSeatView,
} from "@/lib/juegos/a-poco-existe/core";

/**
 * «¿A poco existe?» on one person's phone (FIL-106). It draws that person's view and sends their
 * plays with `send`; it keeps nothing but what is being typed. One thing per screen.
 */

/** Sends one play. When it can tell, it answers whether the play was saved. */
type Send = (action: ApeAction) => void | Promise<boolean>;

/** With this little time left, a finished film that was not sent goes out by itself. */
const AUTO_SEND_MS = 1500;
/** A film that was sent and never showed up in the view can be sent again after this long. */
const RETRY_MS = 5000;
/**
 * A screen ignores taps this long after it appears. «Siguiente» sits where «Puro invento» was, so
 * without this a tap aimed at the old screen would vote on the new film, or skip a reveal.
 */
const GUARD_MS = 700;

const Ficha = ({ card }: { card: ApeCardFace }) => (
  <div className="ape-ficha">
    <span className="ape-etq">
      Película {card.n} de {card.total}
    </span>
    <h2 className="jg-sf">{card.title}</h2>
    <p>{card.plot}</p>
  </div>
);

const Escribir = ({
  paso,
  numero,
  total,
  left,
  send,
}: {
  /** This person, this round, this film: what is half written comes back to it after a reload. */
  paso: string;
  numero: number;
  total: number;
  left: number | null;
  send: Send;
}) => {
  const [title, setTitle] = useBorrador(`${paso}:titulo`, APE_TITLE_MAX);
  const [plot, setPlot] = useBorrador(`${paso}:trama`, APE_PLOT_MAX);
  const [sent, setSent] = useState(false);
  const gone = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = cleanInvention(title, plot) !== null;
  const mandar = () => {
    if (!ready || gone.current) return;
    gone.current = true;
    setSent(true);
    const otraVez = () => {
      if (retry.current) clearTimeout(retry.current);
      gone.current = false;
      setSent(false);
    };
    // When it arrives this form is replaced by the next one; if it never does, let them try again.
    retry.current = setTimeout(otraVez, RETRY_MS);
    void Promise.resolve(send({ type: "invent", title, plot })).then((saved) => {
      if (saved === false) otraVez();
    });
  };
  useEffect(
    () => () => {
      if (retry.current) clearTimeout(retry.current);
    },
    [],
  );
  const fire = useRef(mandar);
  useEffect(() => {
    fire.current = mandar;
  });
  const closing = left !== null && left <= AUTO_SEND_MS;
  useEffect(() => {
    if (closing) fire.current();
  }, [closing]);

  return (
    <form
      className="ape-tel-cuerpo cr-entra"
      onSubmit={(event) => {
        event.preventDefault();
        mandar();
      }}
    >
      <h2 className="jg-sf ape-tel-titulo">
        {numero === 1 ? "Inventa una película" : "Ahora inventa otra"}
      </h2>
      <p className="ape-tel-nota">
        Que suene a que sí existe. Se va a revolver con películas de verdad.
      </p>
      <label className="ape-campo">
        <span className="ape-etq">
          El título{" "}
          <i className="jg-num">
            {[...title].length}/{APE_TITLE_MAX}
          </i>
        </span>
        <textarea
          className="cr-campo"
          rows={2}
          value={title}
          maxLength={APE_TITLE_MAX}
          onChange={(event) => setTitle(event.target.value)}
          disabled={sent}
          enterKeyHint="next"
          autoComplete="off"
        />
      </label>
      <label className="ape-campo">
        <span className="ape-etq">
          De qué trata, en una línea{" "}
          <i className="jg-num">
            {[...plot].length}/{APE_PLOT_MAX}
          </i>
        </span>
        <textarea
          className="cr-campo"
          rows={3}
          value={plot}
          maxLength={APE_PLOT_MAX}
          onChange={(event) => setPlot(event.target.value)}
          disabled={sent}
          enterKeyHint="send"
          autoComplete="off"
        />
      </label>
      <span className="ape-aire" aria-hidden="true" />
      <button
        type="submit"
        className="cr-bt cr-ancho"
        disabled={!ready || sent}
      >
        {sent ? "Mandando…" : numero < total ? "Mandar" : "Mandar la última"}
      </button>
    </form>
  );
};

const Mensaje = ({
  gesto,
  title,
  children,
  seat,
}: {
  gesto: Gesto;
  title: string;
  children?: React.ReactNode;
  seat: { critter: number; seat: number };
}) => (
  <div className="ape-mensaje">
    <Monstruito critter={seat.critter} seat={seat.seat} gesto={gesto} busto />
    <h2 className="jg-sf ape-tel-titulo">{title}</h2>
    {children}
  </div>
);

const Posiciones = ({
  gente,
  view,
}: {
  gente: Gente;
  view: Extract<ApeSeatView, { phase: "scores" | "end" }>;
}) => (
  <ol className="ape-posiciones">
    {view.table.map((row) => {
      const seat = gente.get(row.seatId);
      return seat ? (
        <li
          key={row.seatId}
          data-yo={row.seatId === view.me.id ? "" : undefined}
        >
          <span className="jg-num">{row.place}</span>
          <Monstruito critter={seat.critter} seat={seat.seat} busto />
          <span>{seat.name}</span>
          <b className="jg-sf jg-num">{row.total}</b>
        </li>
      ) : null;
    })}
  </ol>
);

/** What the reveal means for this person, in two lines. */
const loQuePaso = (
  gente: Gente,
  view: Extract<ApeSeatView, { phase: "reveal" }>,
): { gesto: Gesto; title: string; note: string } => {
  const { result, vote, me } = view;
  if (!result.real && result.author === me.id) {
    const believed = result.exists.length;
    return believed > 0
      ? {
          gesto: "ok",
          title:
            believed === 1
              ? "Te creyó una persona"
              : `Te creyeron ${personas(believed)}`,
          note: `+${puntos(believed)} para ti.`,
        }
      : {
          gesto: "no",
          title: "Nadie se la creyó",
          note: "Ni modo. A la otra.",
        };
  }
  const truth = result.real
    ? `Sí existe: es de ${result.year}.`
    : `Puro invento de ${gente.get(result.author)?.name ?? "alguien de aquí"}.`;
  if (vote === null)
    return { gesto: "n", title: "No alcanzaste a votar", note: truth };
  const right = vote === (result.real ? "exists" : "invented");
  if (right)
    return { gesto: "ok", title: "¡Le atinaste!", note: `${truth} +1 punto.` };
  return {
    gesto: "no",
    title: result.real ? "Sí existía" : "Te la creíste",
    note: truth,
  };
};

export const APocoExisteTelefono = ({
  view,
  send,
  offset = 0,
  sinElenco = false,
  sinCabeza = false,
}: {
  view: ApeSeatView;
  /** Sends one play to the room. */
  send: Send;
  /** The room's clock minus this device's, in ms, when the room knows it. */
  offset?: number;
  /** The page already drew the monstruitos (`Elenco`) for these seats. */
  sinElenco?: boolean;
  /** The room draws its own header (monstruito, name, clock) above this. */
  sinCabeza?: boolean;
}) => {
  const left = useRestante(view.deadline, offset);
  const gente = genteDe(view.seats);
  const me = view.me;
  const tono = butaca(me.seat);
  const screen =
    view.phase === "vote" || view.phase === "reveal"
      ? `${view.phase}:${view.card.n}`
      : view.phase;
  const shown = useRef(0);
  useEffect(() => {
    shown.current = Date.now();
  }, [screen]);
  const tocar: Send = (action) => {
    if (Date.now() - shown.current >= GUARD_MS) send(action);
  };
  /** The vote just tapped: marked at once, also on a slow signal. */
  const [tocado, setTocado] = useState<{ screen: string; vote: "exists" | "invented" } | null>(null);
  const votar = (card: number, vote: "exists" | "invented") => {
    if (Date.now() - shown.current < GUARD_MS) return;
    setTocado({ screen, vote });
    void Promise.resolve(send({ type: "vote", card, vote })).then(() => setTocado((antes) => (antes?.vote === vote ? null : antes)));
  };
  const elegido = tocado?.screen === screen ? tocado.vote : view.phase === "vote" && !view.own ? view.vote : null;
  const mine = view.phase === "write" ? view.mine.length : 0;
  const myRow =
    view.phase === "scores" || view.phase === "end"
      ? view.table.find((row) => row.seatId === me.id)
      : undefined;

  const corner =
    view.phase === "write"
      ? `${mine < view.perSeat ? `${mine + 1} de ${view.perSeat}` : "Listo"}${left !== null ? ` · ${reloj(left)}` : ""}`
      : view.phase === "vote"
        ? left !== null
          ? reloj(left)
          : ""
        : view.phase === "reveal"
          ? puntos(view.total)
          : myRow
            ? puntos(myRow.total)
            : "";

  return (
    <div className="ape-caja">
      {sinElenco ? null : (
        <Elenco critters={view.seats.map((seat) => seat.critter)} />
      )}
      <div className="jg ape ape-tel cr" data-fase={view.phase}>
        {sinCabeza ? null : (
          <header
            className="ape-tel-cabeza cr-tarjeta"
            style={{ "--cr-c": tono.hondo } as React.CSSProperties}
          >
            <Monstruito critter={me.critter} seat={me.seat} busto />
            <span className="ape-tel-nombre">{me.name}</span>
            <span className="jg-num ape-tel-esquina">{corner}</span>
          </header>
        )}

        {view.phase === "rules" ? (
          <div className="ape-tel-cuerpo cr-entra">
            <h2 className="jg-sf ape-tel-titulo">¿A poco existe?</h2>
            <p className="ape-tel-nota">
              Vas a inventar dos películas. Luego salen revueltas con películas
              de verdad y todos votan cuál existe.
            </p>
            <p className="ape-tel-nota">
              Un punto por atinarle, y uno por cada persona que se crea las
              tuyas.
            </p>
            <span className="ape-aire" aria-hidden="true" />
            <p className="ape-tel-pie">
              Cuando estén todos, que alguien toque aquí.
            </p>
            <button
              type="button"
              className="cr-bt cr-ancho"
              onClick={() => send({ type: "begin" })}
            >
              Empezar
            </button>
          </div>
        ) : null}

        {view.phase === "write" && mine < view.perSeat ? (
          <Escribir
            key={mine}
            paso={`ape:${me.id}:${view.deadline ?? ""}:${mine}`}
            numero={mine + 1}
            total={view.perSeat}
            left={left}
            send={send}
          />
        ) : null}

        {view.phase === "write" && mine >= view.perSeat ? (
          <div className="ape-tel-cuerpo cr-entra">
            <Mensaje gesto="ok" title="Ya quedaron tus dos" seat={me}>
              <p className="ape-tel-nota">
                Espera a los demás. No le cuentes a nadie cuáles son.
              </p>
            </Mensaje>
            <ul className="ape-mias">
              {view.mine.map((invention, index) => (
                <li key={index}>
                  <span className="jg-sf">{invention.title}</span>
                  <span>{invention.plot}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {view.phase === "vote" && !view.own ? (
          <div className="ape-tel-cuerpo cr-entra">
            <Ficha card={view.card} />
            <h2 className="jg-sf ape-tel-titulo">¿A poco existe?</h2>
            <p className="ape-tel-nota">
              {view.vote
                ? "Puedes cambiar mientras los demás votan."
                : "Puede ser de verdad, o la inventó alguien de aquí."}
            </p>
            <span className="ape-aire" aria-hidden="true" />
            <div className="ape-opciones">
              <button
                type="button"
                className="cr-toca"
                aria-pressed={elegido === "exists"}
                onClick={() =>
                  votar(view.card.n - 1, "exists")
                }
              >
                Sí existe
              </button>
              <button
                type="button"
                className="cr-toca"
                aria-pressed={elegido === "invented"}
                onClick={() =>
                  votar(view.card.n - 1, "invented")
                }
              >
                Puro invento
              </button>
            </div>
          </div>
        ) : null}

        {view.phase === "vote" && view.own ? (
          <div className="ape-tel-cuerpo cr-entra">
            <Ficha card={view.card} />
            <h2 className="jg-sf ape-tel-titulo">Esta la inventaste tú</h2>
            <p className="ape-tel-nota">
              Tú no votas. Pon cara de que no sabes nada y aguanta la risa.
            </p>
            <span className="ape-aire" aria-hidden="true" />
            {view.bluffed ? (
              <p className="ape-tel-pie">
                Listo: en la pantalla sales como si ya hubieras votado.
              </p>
            ) : (
              <>
                <p className="ape-tel-pie">
                  Para que nadie note que no tocas tu teléfono:
                </p>
                <button
                  type="button"
                  className="cr-bt cr-ancho"
                  data-tono="claro"
                  onClick={() =>
                    tocar({ type: "bluff", card: view.card.n - 1 })
                  }
                >
                  Hacer como que voto
                </button>
              </>
            )}
          </div>
        ) : null}

        {view.phase === "reveal"
          ? (() => {
              const paso = loQuePaso(gente, view);
              return (
                <div className="ape-tel-cuerpo cr-entra">
                  <Ficha card={view.card} />
                  <Mensaje gesto={paso.gesto} title={paso.title} seat={me}>
                    <p className="ape-tel-nota">{paso.note}</p>
                  </Mensaje>
                  <span className="ape-aire" aria-hidden="true" />
                  <p className="ape-tel-pie">
                    Llevas {puntos(view.total)}. Sigue sola en unos segundos.
                  </p>
                  <button
                    type="button"
                    className="cr-bt cr-ancho"
                    data-tono="claro"
                    onClick={() =>
                      tocar({ type: "next", card: view.card.n - 1 })
                    }
                  >
                    {view.last ? "Ver el marcador" : "Siguiente"}
                  </button>
                </div>
              );
            })()
          : null}

        {view.phase === "scores" ? (
          <div className="ape-tel-cuerpo cr-entra">
            <h2 className="jg-sf ape-tel-titulo">
              {myRow ? `Quedaste en ${lugarDe(myRow.place)}` : "El marcador"}
            </h2>
            {myRow ? (
              <p className="ape-tel-nota">
                {balance(myRow.right, myRow.fooled)}
              </p>
            ) : null}
            <Posiciones gente={gente} view={view} />
            <span className="ape-aire" aria-hidden="true" />
            <button
              type="button"
              className="cr-bt cr-ancho"
              onClick={() => send({ type: "finish" })}
            >
              Ver el final
            </button>
          </div>
        ) : null}

        {view.phase === "end" ? (
          <div className="ape-tel-cuerpo cr-entra">
            <Mensaje
              gesto={view.awards.winners.includes(me.id) ? "ok" : "n"}
              title={
                view.awards.winners.includes(me.id)
                  ? view.awards.winners.length > 1
                    ? "¡Empataste en primero!"
                    : "¡Ganaste!"
                  : `${view.awards.winners.length > 1 ? "Ganaron" : "Ganó"} ${nombres(gente, view.awards.winners)}`
              }
              seat={me}
            >
              {myRow ? (
                <p className="ape-tel-nota">
                  Hiciste {puntos(myRow.total)}.{" "}
                  {balance(myRow.right, myRow.fooled)}
                </p>
              ) : null}
            </Mensaje>
            <Posiciones gente={gente} view={view} />
          </div>
        ) : null}

        <Barra
          left={view.phase === "write" || view.phase === "vote" ? left : null}
          phaseMs={view.phaseMs}
        />
      </div>
    </div>
  );
};
