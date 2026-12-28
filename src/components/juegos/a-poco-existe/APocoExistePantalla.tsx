"use client";

import "@/components/juegos/juegos.css";
import { Confeti, PAUSA } from "@/components/juegos/Cristal";
import "@/components/juegos/a-poco-existe/a-poco-existe.css";
import {
  butaca,
  Elenco,
  Monstruito,
} from "@/components/juegos/monstruitos/Monstruito";
import {
  Barra,
  Caras,
  genteDe,
  juntar,
  lugarDe,
  nombres,
  Palomita,
  personas,
  puntos,
  reloj,
  resumen,
  useRestante,
  veces,
  type Gente,
} from "@/components/juegos/a-poco-existe/piezas";
import type {
  ApeAwards,
  ApeCardFace,
  ApeResult,
  ApeScore,
  ApeScreenView,
} from "@/lib/juegos/a-poco-existe/core";

/**
 * «¿A poco existe?» on the shared screen (FIL-106): the TV, iPad or laptop the whole room looks at.
 * It only draws a view; it sends nothing. It fills the box it is put in and keeps the proportions
 * of the drawn board (1280 × 720).
 */

const REGLAS = [
  "Cada quien inventa dos películas en su teléfono: el título y de qué trata, en una línea.",
  "Aquí salen una por una, revueltas con películas de verdad que suenan a invento. Todos votan: sí existe o puro invento.",
  "Un punto por atinarle. Si la inventaste tú, ganas uno por cada persona que creyó que existía.",
];

const Cartel = ({
  card,
  children,
}: {
  card: ApeCardFace;
  children: React.ReactNode;
}) => (
  <div className="ape-cartel">
    <span className="ape-etq">La película</span>
    <h1 className="jg-sf" data-largo={card.title.length > 38 ? "" : undefined}>
      {card.title}
    </h1>
    <p>{card.plot}</p>
    {children}
  </div>
);

const Anterior = ({
  gente,
  result,
}: {
  gente: Gente;
  result: ApeResult | null;
}) =>
  result ? (
    <div className="ape-anterior">
      <span className="ape-etq">La anterior</span>
      <span className="jg-sf ape-anterior-titulo">{result.title}</span>
      <span className="ape-anterior-nota">{resumen(gente, result)}</span>
    </div>
  ) : null;

const Votaron = ({
  gente,
  label,
  ids,
  right,
  note,
  tone,
}: {
  gente: Gente;
  label: string;
  ids: readonly string[];
  right: boolean;
  note: string;
  tone: "bien" | "oro" | "suave";
}) => (
  <div className="ape-voto">
    <span className="ape-etq">{label}</span>
    <Caras
      gente={gente}
      ids={ids}
      gesto={ids.length === 0 ? "n" : right ? "ok" : "no"}
    />
    <span className="ape-voto-nombres">
      {ids.length > 0 ? nombres(gente, ids) : "Nadie"}
    </span>
    {ids.length > 0 ? (
      <span className="ape-voto-nota" data-tono={tone}>
        {note}
      </span>
    ) : null}
  </div>
);

const Destape = ({ gente, result }: { gente: Gente; result: ApeResult }) => {
  const author = result.real ? null : gente.get(result.author);
  const believed = result.exists.length;
  return (
    <>
      <Votaron
        gente={gente}
        label="Dijeron que existe"
        ids={result.exists}
        right={result.real}
        tone={result.real ? "bien" : "oro"}
        note={
          result.real
            ? `Atinaron: +1 ${believed === 1 ? "" : "cada quien"}`.trim()
            : `Se la creyeron: +${believed} para ${author?.name ?? "quien la inventó"}`
        }
      />
      <Votaron
        gente={gente}
        label="Dijeron puro invento"
        ids={result.invented}
        right={!result.real}
        tone={result.real ? "suave" : "bien"}
        note={
          result.real
            ? "No se la creyeron"
            : `Atinaron: +1 ${result.invented.length === 1 ? "" : "cada quien"}`.trim()
        }
      />
      {result.silent.length > 0 ? (
        <p className="ape-callados">
          Sin votar: {nombres(gente, result.silent)}
        </p>
      ) : null}
    </>
  );
};

const Veredicto = ({ gente, result }: { gente: Gente; result: ApeResult }) => {
  if (result.real) {
    return (
      <div className="ape-veredicto cr-sello" data-verdad="si" style={PAUSA}>
        <Palomita />
        <strong className="jg-sf">Sí existe</strong>
        <span className="jg-num ape-veredicto-dato">Es de {result.year}</span>
      </div>
    );
  }
  const author = gente.get(result.author);
  return (
    <div
      className="ape-veredicto cr-tarjeta cr-sello"
      data-verdad="no"
      style={
        {
          ...PAUSA,
          "--cr-c": author ? butaca(author.seat).hondo : "#39424c",
        } as React.CSSProperties
      }
    >
      {author ? (
        <Monstruito
          critter={author.critter}
          seat={author.seat}
          gesto="ok"
          busto
        />
      ) : null}
      <strong className="jg-sf">Puro invento</strong>
      <span className="ape-veredicto-dato">
        La inventó {author?.name ?? "alguien"}
      </span>
    </div>
  );
};

const Tabla = ({
  gente,
  table,
  compact = false,
}: {
  gente: Gente;
  table: readonly ApeScore[];
  compact?: boolean;
}) => (
  <ol
    className={compact ? "ape-tabla" : "ape-tabla cr-entra"}
    data-filas={table.length > 5 ? "muchas" : undefined}
    data-chica={compact ? "" : undefined}
  >
    {table.map((row) => {
      const seat = gente.get(row.seatId);
      if (!seat) return null;
      return (
        <li
          key={row.seatId}
          data-primero={row.place === 1 && row.total > 0 ? "" : undefined}
        >
          <span className="jg-sf jg-num ape-tabla-lugar">{row.place}</span>
          <Monstruito
            critter={seat.critter}
            seat={seat.seat}
            gesto={row.place === 1 && row.total > 0 ? "ok" : "n"}
            busto
          />
          <span className="ape-tabla-nombre">{seat.name}</span>
          <span className="ape-tabla-detalle">
            Atinó {row.right} · Le creyeron {row.fooled}
          </span>
          <b className="jg-sf jg-num">{row.total}</b>
        </li>
      );
    })}
  </ol>
);

const Final = ({
  gente,
  table,
  awards,
}: {
  gente: Gente;
  table: readonly ApeScore[];
  awards: ApeAwards;
}) => {
  const top = table[0]?.total ?? 0;
  const lie =
    awards.lies[0] && awards.lies[0].believed > 0 ? awards.lies[0] : null;
  const gana = gente.get(awards.winners[0] ?? "");
  return (
    <div className="ape-tele-cuerpo ape-final cr-entra">
      <Confeti />
      <div
        className="ape-final-gana cr-tarjeta"
        // The winner's color, as the tint of their card.
        style={
          {
            "--cr-c": gana ? butaca(gana.seat).hondo : undefined,
          } as React.CSSProperties
        }
      >
        <span className="ape-etq">
          {awards.winners.length > 1 ? "Empate" : "Ganó"}
        </span>
        <Caras
          gente={gente}
          ids={awards.winners}
          gesto="ok"
          className="ape-final-caras"
        />
        <h1 className="jg-sf">{nombres(gente, awards.winners)}</h1>
        <p className="jg-num">
          Con {puntos(top)}
          {awards.winners.length > 1 ? " cada quien" : ""}
        </p>
      </div>
      <div className="ape-lado ape-final-lado cr-entra">
        {lie ? (
          <div className="ape-anterior">
            <span className="ape-etq">La mentira de la noche</span>
            <span className="jg-sf ape-anterior-titulo">{lie.title}</span>
            <span className="ape-anterior-nota">
              De {gente.get(lie.author)?.name ?? "alguien"}: se la{" "}
              {lie.believed === 1 ? "creyó" : "creyeron"}{" "}
              {personas(lie.believed)}
            </span>
          </div>
        ) : null}
        {awards.nose ? (
          <div className="ape-anterior">
            <span className="ape-etq">Mejor olfato</span>
            <span className="jg-sf ape-anterior-titulo">
              {nombres(gente, awards.nose.seats)}
            </span>
            <span className="ape-anterior-nota">
              Le {awards.nose.seats.length === 1 ? "atinó" : "atinaron"} a{" "}
              {awards.nose.right}
            </span>
          </div>
        ) : null}
        {awards.liar ? (
          <div className="ape-anterior">
            <span className="ape-etq">Quien mejor miente</span>
            <span className="jg-sf ape-anterior-titulo">
              {nombres(gente, awards.liar.seats)}
            </span>
            <span className="ape-anterior-nota">
              Le creyeron {veces(awards.liar.fooled)}
            </span>
          </div>
        ) : null}
        <Tabla gente={gente} table={table} compact />
      </div>
    </div>
  );
};

/** Who leads the table, said the way the room would: one name, or the ones tied at the top. */
const punteros = (gente: Gente, table: readonly ApeScore[]) => {
  const first = table.filter((row) => row.place === 1 && row.total > 0);
  if (first.length === 0) return "";
  const who = nombres(
    gente,
    first.map((row) => row.seatId),
  );
  return first.length === 1
    ? `${who} va en ${lugarDe(1)}. `
    : `${who} van empatados en ${lugarDe(1)}. `;
};

export const APocoExistePantalla = ({
  view,
  offset = 0,
  sinElenco = false,
}: {
  view: ApeScreenView;
  /** The room's clock minus this device's, in ms, when the room knows it. */
  offset?: number;
  /** The page already drew the monstruitos (`Elenco`) for these seats. */
  sinElenco?: boolean;
}) => {
  const left = useRestante(view.deadline, offset);
  const gente = genteDe(view.seats);
  const everyone = view.seats.map((seat) => seat.id);
  const film =
    view.phase === "vote" || view.phase === "reveal"
      ? `Película ${view.card.n} de ${view.card.total}`
      : null;

  return (
    <div className="ape-caja">
      {sinElenco ? null : (
        <Elenco critters={view.seats.map((seat) => seat.critter)} />
      )}
      <div className="jg ape ape-tele cr" data-fase={view.phase}>
        <div className="ape-tele-arriba">
          <b>¿A poco existe?</b>
          <span className="jg-num">
            {film ??
              (view.phase === "write"
                ? "Todos inventan"
                : view.phase === "scores"
                  ? "El marcador"
                  : view.phase === "end"
                    ? "Se acabó"
                    : "Cómo se juega")}
          </span>
        </div>

        {view.phase === "rules" ? (
          <div className="ape-tele-cuerpo ape-reglas cr-entra">
            <div className="ape-reglas-texto">
              <h1 className="jg-sf">¿A poco existe?</h1>
              <p>
                Sale una película con su trama. ¿Existe de verdad, o la inventó
                alguien de aquí?
              </p>
              <ol>
                {REGLAS.map((regla, index) => (
                  <li key={regla}>
                    <span className="jg-sf">{index + 1}</span>
                    <span>{regla}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="ape-lado">
              <div className="ape-voto">
                <span className="ape-etq">Juegan</span>
                <Caras gente={gente} ids={everyone} />
                <span className="ape-voto-nombres">
                  {juntar(view.seats.map((seat) => seat.name))}
                </span>
                <span className="ape-voto-nota" data-tono="suave">
                  Cuando estén listos, toquen «Empezar» en cualquier teléfono.
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {view.phase === "write" ? (
          <div className="ape-tele-cuerpo ape-escriben cr-entra">
            <div className="ape-cartel">
              <span className="ape-etq">En su teléfono</span>
              <h1 className="jg-sf">Inventen dos películas</h1>
              <p>
                El título y de qué trata, en una línea. Que suenen a que sí
                existen: se van a revolver con películas de verdad.
              </p>
              {left !== null ? (
                <div className="ape-veredicto" data-verdad="reloj">
                  <strong className="jg-sf jg-num">{reloj(left)}</strong>
                  <span className="ape-veredicto-dato">
                    Al acabarse el tiempo, entra lo que ya mandaron
                  </span>
                </div>
              ) : null}
            </div>
            <ul className="ape-lado ape-avance">
              {view.seats.map((seat) => {
                const sent = view.sent[seat.id] ?? 0;
                return (
                  <li
                    key={seat.id}
                    data-listo={sent >= view.perSeat ? "" : undefined}
                  >
                    <Monstruito
                      critter={seat.critter}
                      seat={seat.seat}
                      gesto={sent >= view.perSeat ? "ok" : "n"}
                      busto
                    />
                    <span>{seat.name}</span>
                    <b className="jg-num">
                      {sent >= view.perSeat
                        ? "Listo"
                        : `${sent} de ${view.perSeat}`}
                    </b>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {view.phase === "vote" ? (
          <div className="ape-tele-cuerpo cr-entra">
            <Cartel card={view.card}>
              <div className="ape-veredicto" data-verdad="duda">
                <strong className="jg-sf">¿A poco existe?</strong>
                <span className="jg-num ape-veredicto-dato">
                  {left !== null ? reloj(left) : "Voten en su teléfono"}
                </span>
              </div>
            </Cartel>
            <div className="ape-lado">
              <div className="ape-voto">
                <span className="ape-etq">Ya contestaron</span>
                <Caras gente={gente} ids={view.answered} />
                <span className="ape-voto-nombres">
                  {view.answered.length > 0
                    ? nombres(gente, view.answered)
                    : "Nadie todavía"}
                </span>
                <span className="ape-voto-nota" data-tono="suave">
                  {view.answered.length >= view.seats.length
                    ? "Ya están todos"
                    : `Faltan ${view.seats.length - view.answered.length}`}
                </span>
              </div>
              <Anterior gente={gente} result={view.previous} />
            </div>
          </div>
        ) : null}

        {view.phase === "reveal" ? (
          <div className="ape-tele-cuerpo">
            <Cartel card={view.card}>
              <Veredicto gente={gente} result={view.result} />
            </Cartel>
            {/* Who said what comes after the verdict has landed. */}
            <div
              className="ape-lado cr-entra"
              style={{ "--cr-espera": "820ms" } as React.CSSProperties}
            >
              <Destape gente={gente} result={view.result} />
              <Anterior gente={gente} result={view.previous} />
            </div>
          </div>
        ) : null}

        {view.phase === "scores" ? (
          <div className="ape-tele-cuerpo ape-marcador cr-entra">
            <h1 className="jg-sf">Así quedaron</h1>
            <Tabla gente={gente} table={view.table} />
            <p className="ape-marcador-pie">
              {punteros(gente, view.table)}
              Falta ver quién mintió mejor.
            </p>
          </div>
        ) : null}

        {view.phase === "end" ? (
          <Final gente={gente} table={view.table} awards={view.awards} />
        ) : null}

        <Barra
          left={view.phase === "write" || view.phase === "vote" ? left : null}
          phaseMs={view.phaseMs}
        />
      </div>
    </div>
  );
};
