import Link from "next/link";
import type { ReactNode } from "react";
import { Marcador } from "@/components/juegos/Marcador";
import { cn } from "@/lib/cn";
import { MAYOR_LENSES, type MayorLensId } from "@/lib/juegos/mayor/core";
import { DUELOS_PATH, expiresLine, headToHeadScore, RETO_JUEGOS, retoPath } from "@/lib/juegos/retos/core";
import type { RetoResult } from "@/lib/juegos/retos/result";
import type { MyRetoItem, TeTocaItem } from "@/lib/juegos/retos/store";
import { focusRing } from "@/lib/ui";

/**
 * Retos (FIL-I53): the pieces every reto screen shares. Names are first names (or initials) only;
 * avatars are an initial on a colour picked from the name, never a photo or an email.
 */

const TONES = ["bg-accent text-[#1c0c04]", "bg-affinity text-ink", "bg-star text-ink", "bg-success text-ink", "bg-cine text-ink"];

const toneOf = (seed: string) => {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length]!;
};

export const RetoAvatar = ({ initial, seed, size = "md", me = false }: { initial: string; seed?: string; size?: "sm" | "md" | "lg"; me?: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      "flex shrink-0 items-center justify-center rounded-full font-semibold",
      size === "sm" && "size-6 text-[11px]",
      size === "md" && "size-10 text-[15px]",
      size === "lg" && "size-14 text-xl",
      me ? "border border-line bg-chrome text-paper" : toneOf(seed ?? initial),
    )}
  >
    {initial}
  </span>
);

export const Eyebrow = ({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "success" | "fog" }) => (
  <p
    className={cn(
      "truncate text-[11px] font-semibold uppercase tracking-[0.16em]",
      tone === "accent" ? "text-accent" : tone === "success" ? "text-success" : "text-fog",
    )}
  >
    {children}
  </p>
);

/** «Te toca» (board Comp-2-portada): retos waiting for the person, oldest first. */
export const TeTocaBlock = ({ items, now }: { items: TeTocaItem[]; now: Date }) => {
  if (items.length === 0) return null;
  const soonest = items.reduce((min, item) => (item.expiresAt < min ? item.expiresAt : min), items[0]!.expiresAt);
  return (
    <section aria-labelledby="te-toca" className="rounded-[1.4rem] border border-accent/40 bg-surface px-3.5 py-3" data-retos="te-toca">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="te-toca" className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          Te toca · {items.length === 1 ? "1 reto" : `${items.length} retos`}
        </h2>
        <span className="text-xs text-fog">{expiresLine(soonest, now).replace("Vence", "El primero vence")}</span>
      </div>
      <ul className="mt-1">
        {items.map((item, index) => (
          <li key={item.retoId}>
            <Link
              href={retoPath(item.retoId)}
              className={cn("flex min-h-14 items-center gap-3 py-1.5 text-left", index > 0 && "border-t border-line", focusRing)}
            >
              <RetoAvatar initial={item.initial} seed={item.fromName} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[15px] font-semibold text-paper">{item.fromName} te retó</b>
                <span className="truncate text-sm text-fog">{item.line}</span>
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold",
                  index === 0 ? "bg-accent text-[#1c0c04]" : "border border-line bg-chrome text-paper",
                )}
              >
                {item.started ? "Seguir" : "Jugar"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const STATE_LABEL: Record<MyRetoItem["state"], string> = {
  esperando: "Esperando",
  "te-toca": "Te toca",
  ganaste: "Ganaste",
  perdiste: "Perdiste",
  empate: "Empate",
  jugando: "A medias",
};

/** The person's latest retos (Duelos): who, which game, how it stands. */
export const MyRetosList = ({ items }: { items: MyRetoItem[] }) => (
  <ul className="border-b border-line" data-retos="mios">
    {items.map((item) => (
      <li key={item.retoId}>
        <Link href={retoPath(item.retoId)} className={cn("flex min-h-14 items-center gap-3 border-t border-line py-2 text-left", focusRing)}>
          <RetoAvatar initial={item.initial} seed={item.otherName} size="sm" />
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-sm font-semibold text-paper">
              {item.mine === "from" ? `Retaste a ${item.otherName === "Enlace" ? "un enlace" : item.otherName}` : `${item.otherName} te retó`}
            </b>
            <span className="truncate text-xs text-fog">
              {RETO_JUEGOS[item.juego].name} · {item.line}
            </span>
          </span>
          <span
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold",
              item.state === "ganaste" && "border-success/50 bg-success/15 text-success",
              item.state === "te-toca" && "border-accent/50 bg-accent/15 text-accent",
              !["ganaste", "te-toca"].includes(item.state) && "border-line bg-chrome text-fog",
            )}
          >
            {STATE_LABEL[item.state]}
          </span>
        </Link>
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

const scoreLabel = (result: RetoResult, score: number | null) =>
  score == null ? "—" : result.juego === "gustos" ? `${score} de 7` : String(score);

/**
 * The common closing screen of a duel (FIL-I53-7, FIL-I96): scoreboard, detail, history between the two,
 * and the rematch slot (a client button the page passes in).
 */
export const RetoResultView = ({ result, rematch, now }: { result: RetoResult; rematch?: ReactNode; now: Date }) => {
  const lens = result.juego === "mayor" ? MAYOR_LENSES[result.lens as MayorLensId]?.short : undefined;
  const { h2h } = result;
  return (
    <Marcador
      juego={RETO_JUEGOS[result.juego].name}
      detalle={lens}
      titular={headlineOf(result)}
      volver={DUELOS_PATH}
      volverLabel="Volver a Duelos"
      yo={{ name: "Tú", score: scoreLabel(result, result.me.score), marks: result.me.marks }}
      rival={{ name: result.other.name, score: scoreLabel(result, result.other.score), marks: result.other.score == null ? [] : result.other.marks }}
      gana={result.outcome === "ganaste" ? "yo" : result.outcome === "perdiste" ? "rival" : null}
      data-retos="resultado"
      data-estado-reto={result.state}
      data-desenlace={result.outcome ?? "pendiente"}
      acciones={
        <>
          {h2h ? (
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
        </>
      }
    >
      {result.detail.length > 0 ? (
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
