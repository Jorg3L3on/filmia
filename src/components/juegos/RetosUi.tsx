import Link from "next/link";
import type { ReactNode } from "react";
import { DescartarDuelo } from "@/components/juegos/DescartarDuelo";
import { AvatarDe } from "@/components/juegos/monstruitos/Avatar";
import { Marcador } from "@/components/juegos/Marcador";
import { cn } from "@/lib/cn";
import { MAYOR_LENSES, type MayorLensId } from "@/lib/juegos/mayor/core";
import { DUELOS_PATH, expiresLine, headToHeadScore, RETO_JUEGOS, retoPath } from "@/lib/juegos/retos/core";
import type { RetoPar, RetoResult } from "@/lib/juegos/retos/result";
import type { MyRetoItem, TeTocaItem } from "@/lib/juegos/retos/store";
import { focusRing } from "@/lib/ui";

/**
 * Retos (FIL-I53): the pieces every reto screen shares. Names are first names only; each person is
 * a monstruito picked from the name, never a photo or an email.
 */

/** «Te toca» (board Comp-2-portada): retos waiting for the person, oldest first. */
export const TeTocaBlock = ({ items, now }: { items: TeTocaItem[]; now: Date }) => {
  if (items.length === 0) return null;
  const soonest = items.reduce((min, item) => (item.expiresAt < min ? item.expiresAt : min), items[0]!.expiresAt);
  return (
    <section aria-labelledby="te-toca" data-retos="te-toca">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="te-toca" className="ex-sf ex-subtitulo">
          Te toca
        </h2>
        <span className="ex-nota">{items.length === 1 ? expiresLine(soonest, now) : expiresLine(soonest, now).replace("Vence", "El primero vence")}</span>
      </div>
      <ul className="ex-panel ex-gente">
        {items.map((item, index) => (
          <li key={item.retoId}>
            <Link href={retoPath(item.retoId)} className={focusRing}>
              <AvatarDe nombre={item.fromName} />
              <span className="ex-gente-texto">
                <b>{item.fromName} te retó</b>
                <span>{item.line}</span>
              </span>
              <span className={cn("ex-boton is-chico", index === 0 ? "ex-cristal" : "ex-vidrio")}>{item.started ? "Seguir" : "Jugar"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const STATE_LABEL: Record<Exclude<MyRetoItem["state"], "jugando">, string> = {
  esperando: "Esperando",
  "te-toca": "Te toca",
  ganaste: "Ganaste",
  perdiste: "Perdiste",
  empate: "Empate",
  cancelado: "Cancelado",
};

/** The person's latest retos (Duelos): who, which game, how it stands. One left half played can be thrown away. */
export const MyRetosList = ({ items }: { items: MyRetoItem[] }) => (
  <ul className="ex-panel ex-gente" data-retos="mios">
    {items.map((item) => (
      <li key={item.retoId} className={item.state === "jugando" ? "is-fila" : undefined} data-estado={item.state}>
        <Link href={retoPath(item.retoId)} className={cn("min-w-0 flex-1", item.state === "jugando" && "flex items-center gap-3", focusRing)}>
          <AvatarDe nombre={item.otherName} />
          <span className="ex-gente-texto">
            <b>{item.mine === "from" ? `Retaste a ${item.otherName === "Enlace" ? "un enlace" : item.otherName}` : `${item.otherName} te retó`}</b>
            <span>
              {RETO_JUEGOS[item.juego].name} · {item.line}
            </span>
          </span>
          {item.state === "jugando" ? null : (
            <span className="ex-estado" data-tono={item.state === "ganaste" ? "bien" : item.state === "perdiste" ? "mal" : undefined}>
              {STATE_LABEL[item.state]}
            </span>
          )}
        </Link>
        {item.state === "jugando" ? <DescartarDuelo retoId={item.retoId} nombre={item.otherName} /> : null}
      </li>
    ))}
  </ul>
);

const headlineOf = (result: RetoResult) => {
  const name = result.other.name;
  if (result.state === "cancelado") return "Duelo cancelado";
  if (result.state === "vencido") return "Este reto venció";
  if (result.outcome === "ganaste") return result.other.userId ? `Le ganaste a ${name}` : "Le ganaste a tu enlace";
  if (result.outcome === "perdiste") return result.other.userId ? `${name} te ganó` : "Tu enlace te ganó";
  if (result.outcome === "empate") return result.juego === "mayor" ? `Empate: cayeron en el mismo par` : `Empate con ${name}`;
  return result.other.userId ? `Esperando a ${name}` : "Esperando a quien abra tu enlace";
};

const scoreLabel = (score: number | null) => (score == null ? "—" : String(score));

/** What each one picked, pair by pair (Duelo de gustos). */
const Pares = ({ titulo, pares }: { titulo: string; pares: readonly RetoPar[] }) =>
  pares.length === 0 ? null : (
    <section className="jg-final-pares" data-retos="pares">
      <h3>{titulo}</h3>
      <ol>
        {pares.map((par, index) => (
          <li key={index} data-ok={String(par.ok)}>
            <i aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                <path d={par.ok ? "M5 12.5l4.5 4.5L19 7.5" : "M6.5 6.5l11 11M17.5 6.5l-11 11"} />
              </svg>
            </i>
            <span>
              <b>{par.elegida}</b>
              <span>en vez de {par.otra}</span>
            </span>
            <span className="sr-only">{par.ok ? "Acertó" : "Falló"}</span>
          </li>
        ))}
      </ol>
    </section>
  );

/** Why a duel ended without a winner. */
const cierreDe = (result: RetoResult) =>
  result.state === "cancelado"
    ? result.juego === "gustos"
      ? "Alguien dejó de compartir sus notas en juegos, y sin ellas no hay duelo. No cuenta para nadie."
      : "Este duelo ya no sigue. No cuenta para nadie."
    : result.state === "vencido"
      ? "Pasaron las 48 horas y no lo jugaron los dos. No cuenta para nadie."
      : null;

/**
 * The common closing screen of a duel (FIL-I53-7, FIL-I96): scoreboard, detail, history between the two,
 * and the rematch slot (a client button the page passes in).
 */
export const RetoResultView = ({ result, rematch, now }: { result: RetoResult; rematch?: ReactNode; now: Date }) => {
  const lens = result.juego === "mayor" ? MAYOR_LENSES[result.lens as MayorLensId]?.short : undefined;
  const { h2h } = result;
  const cierre = cierreDe(result);
  const cancelado = result.state === "cancelado";
  const deSiete = result.juego === "gustos" ? "de 7" : undefined;
  return (
    <Marcador
      juego={RETO_JUEGOS[result.juego].name}
      detalle={lens}
      titular={headlineOf(result)}
      volver={DUELOS_PATH}
      volverLabel="Volver a Duelos"
      yo={{ name: "Tú", score: cancelado ? null : scoreLabel(result.me.score), de: result.me.score == null ? undefined : deSiete, marks: result.me.marks }}
      rival={{ name: result.other.name, score: cancelado ? null : scoreLabel(result.other.score), de: result.other.score == null ? undefined : deSiete, marks: result.other.score == null ? [] : result.other.marks }}
      festejo={result.retoId}
      gana={result.outcome === "ganaste" ? "yo" : result.outcome === "perdiste" ? "rival" : null}
      data-retos="resultado"
      data-estado-reto={result.state}
      data-desenlace={result.outcome ?? "pendiente"}
      acciones={
        <>
          {cierre ? <p data-retos="cierre">{cierre}</p> : null}
          {h2h && !cancelado ? (
            <p className="jg-final-duelo-historial" data-retos="historial">
              Entre ustedes dos
              <b className="jg-sf jg-num">{h2h.played === 0 ? "Primer duelo" : headToHeadScore(h2h)}</b>
              {h2h.ties > 0 ? <span>{h2h.ties === 1 ? "1 empate" : `${h2h.ties} empates`}</span> : null}
            </p>
          ) : null}
          {result.state === "esperando" ? (
            <p>
              {result.other.userId
                ? `Le avisamos a ${result.other.name}. Tiene 48 horas; si no juega, el reto se borra sin castigo.`
                : "Comparte el enlace: dura 48 horas y se juega sin cuenta."}{" "}
              {expiresLine(result.expiresAt, now)}.
            </p>
          ) : null}
          {rematch}
          {rematch ? (
            <p>
              {result.juego === "trivia"
                ? `La revancha manda cinco preguntas nuevas a ${result.other.name}.`
                : result.juego === "gustos"
                  ? "La revancha arma siete pares nuevos."
                  : "La revancha es una secuencia nueva: juegas tú primero."}
            </p>
          ) : null}
          {!rematch && cierre ? (
            <Link href={DUELOS_PATH} className="jg-cristal jg-press">
              Volver a Duelos
            </Link>
          ) : null}
        </>
      }
    >
      {cancelado ? (
        false
      ) : result.pares && result.pares.mios.length + result.pares.suyos.length > 0 ? (
        <>
          <Pares titulo={`Tú adivinando a ${result.other.name}`} pares={result.pares.mios} />
          <Pares titulo={`${result.other.name} adivinándote a ti`} pares={result.pares.suyos} />
        </>
      ) : result.detail.length > 0 ? (
        <table className="jg-final-duelo-tabla" data-retos="detalle">
          <thead>
            <tr>
              <th scope="col">{result.juego === "trivia" ? "Pregunta" : "Par"}</th>
              <th scope="col">Tú</th>
              <th scope="col">{result.other.name}</th>
            </tr>
          </thead>
          <tbody>
            {result.detail.map((row, index) => (
              <tr key={index}>
                <th scope="row">{row.label}</th>
                <td data-ok={row.mineOk == null ? undefined : String(row.mineOk)}>{row.mine}</td>
                <td data-ok={row.theirsOk == null ? undefined : String(row.theirsOk)}>{row.theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : undefined}
    </Marcador>
  );
};
