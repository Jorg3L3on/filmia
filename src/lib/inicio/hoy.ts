import { TANDA_PATH } from "@/lib/juegos/core";
import { retoPath, RETO_JUEGOS, RETO_MS, type RetoJuegoId } from "@/lib/juegos/retos/core";
import type { AhoraDiaria } from "@/lib/juegos/portada-ahora";
import type { LeTocaItem, TeTocaItem } from "@/lib/juegos/retos/store";

/**
 * What Inicio says about today (FIL-I85-2), pure: the notice under the marquee (a reto waiting for
 * you, one waiting for the rival, or today's tanda) and the «Hoy» tickets. The page reads the
 * database (`hoy-store.ts`); everything decided lives here. No streaks, no penalties.
 */

// ---------------------------------------------------------------------------
// Time and score
// ---------------------------------------------------------------------------

/** «9 h», «47 min». */
export const remainingLabel = (expiresAt: Date, now: Date) => {
  const ms = Math.max(0, expiresAt.getTime() - now.getTime());
  const hours = Math.floor(ms / 3_600_000);
  return hours >= 1 ? `${hours} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`;
};

/** The share of the 48 hours still left, 1 → 0: the ring around the rival's initial. */
export const remainingFraction = (expiresAt: Date, now: Date) =>
  Math.min(1, Math.max(0, (expiresAt.getTime() - now.getTime()) / RETO_MS));

/** Each game scores in its own unit; the notice shows every one out of ten points. */
export const puntosDeDiez = (juego: RetoJuegoId, score: number) => {
  const raw = juego === "gustos" ? (score / 7) * 10 : juego === "trivia" ? score / 50 : score;
  return Math.min(10, Math.max(0, Math.round(raw)));
};

// ---------------------------------------------------------------------------
// The notice
// ---------------------------------------------------------------------------

/** A reto the person sent that the rival has not finished. */
export type EsperaItem = LeTocaItem;

export type TandaPendiente = { answered: number; total: number; epoch: { from: number; to: number } };

type AvisoReto = {
  initial: string;
  juego: RetoJuegoId;
  eyebrow: string;
  title: string;
  puntos: number;
  puntosLabel: string;
  fraction: number;
};

export type Aviso =
  | ({ kind: "turno"; boton: string; href: string } & AvisoReto)
  | ({ kind: "espera" } & AvisoReto)
  | { kind: "tanda"; eyebrow: string; title: string; line: string; boton: string; href: string };

const retosLabel = (count: number) => `${count} retos`;

/** One notice or none: Tu turno, then Le toca al rival, then the tanda of the day when nothing of it is played. */
export const avisoOf = ({ teToca, espera, tanda, now }: { teToca: TeTocaItem[]; espera: EsperaItem[]; tanda: TandaPendiente | null; now: Date }): Aviso | null => {
  const first = teToca[0];
  if (first) {
    const puntos = puntosDeDiez(first.juego, first.fromScore);
    const left = remainingLabel(first.expiresAt, now);
    return {
      kind: "turno",
      initial: first.initial,
      juego: first.juego,
      eyebrow: teToca.length === 1 ? `Tu turno · ${left}` : `${retosLabel(teToca.length)} · ${left}`,
      title: `${first.fromName} · ${RETO_JUEGOS[first.juego].name}`,
      puntos,
      puntosLabel: `${puntos} de 10`,
      fraction: remainingFraction(first.expiresAt, now),
      boton: first.started ? "Seguir" : "Responder",
      href: retoPath(first.retoId),
    };
  }
  const waiting = espera[0];
  if (waiting) {
    const puntos = puntosDeDiez(waiting.juego, waiting.fromScore);
    const left = remainingLabel(waiting.expiresAt, now);
    return {
      kind: "espera",
      initial: waiting.initial,
      juego: waiting.juego,
      eyebrow: espera.length === 1 ? `Esperando · ${left}` : `Esperando ${retosLabel(espera.length)} · ${left}`,
      title: `Le toca a ${waiting.toName}`,
      puntos,
      puntosLabel: `${puntos} de 10`,
      fraction: remainingFraction(waiting.expiresAt, now),
    };
  }
  if (tanda && tanda.answered === 0) {
    return {
      kind: "tanda",
      eyebrow: "La tanda de hoy",
      title: "Cinco cartas nuevas",
      line: `De ${tanda.epoch.from} a ${tanda.epoch.to}`,
      boton: "Jugar",
      href: TANDA_PATH,
    };
  }
  return null;
};

// ---------------------------------------------------------------------------
// «Hoy»: the tickets
// ---------------------------------------------------------------------------

export type Boleto = {
  id: "tanda" | "diaria" | "estreno";
  name: string;
  /** «Nueva», «3 de 5», «Hecha», «A medias», «Estreno hoy». */
  estado: string;
  href: string;
  posters: string[];
  /** The game's drawing when there are no posters (see `GameGlyph`). */
  glyph: string;
  /** Something to do: the arrow is lit. */
  activo: boolean;
};

export const tandaChip = (answered: number, total: number) =>
  total === 0 || answered === 0 ? "Nueva" : answered >= total ? "Hecha" : `${answered} de ${total}`;

export type BoletosInput = {
  tanda: { answered: number; total: number; posters: string[] };
  /** The daily `juegaAhora` offers, with the posters of its round; null once the day is closed. */
  diaria: (AhoraDiaria & { posters: string[] }) | null;
  /** Today's premiere in Mexican theatres, when there is one. */
  estreno: { tmdbId: number; name: string; posterPath: string | null } | null;
};

export const boletosOf = ({ tanda, diaria, estreno }: BoletosInput): Boleto[] => {
  const tandaDone = tanda.total > 0 && tanda.answered >= tanda.total;
  const out: Boleto[] = [
    {
      id: "tanda",
      name: "La tanda",
      estado: tandaChip(tanda.answered, tanda.total),
      href: TANDA_PATH,
      posters: tanda.posters.slice(0, 5),
      glyph: "tanda",
      activo: !tandaDone,
    },
  ];
  if (diaria && diaria.state !== "played") {
    out.push({
      id: "diaria",
      name: diaria.name,
      estado: diaria.state === "half" ? "A medias" : "Nueva",
      href: diaria.href,
      posters: diaria.posters.slice(0, 3),
      glyph: diaria.id,
      activo: true,
    });
  }
  if (estreno) {
    out.push({
      id: "estreno",
      name: estreno.name,
      estado: "Estreno hoy",
      href: `/titulos/tmdb/pelicula/${estreno.tmdbId}`,
      posters: estreno.posterPath ? [estreno.posterPath] : [],
      glyph: "cine",
      activo: false,
    });
  }
  return out;
};
