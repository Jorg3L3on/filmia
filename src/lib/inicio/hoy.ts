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

export type TandaPendiente = { answered: number; total: number; epoch: { from: number; to: number }; posters?: string[] };

/** The reto games by the short name the notice has room for. */
const JUEGO_CORTO: Record<RetoJuegoId, string> = { mayor: "Mayor o menor", trivia: "Trivia", gustos: "Gustos" };

type AvisoReto = {
  initial: string;
  juego: RetoJuegoId;
  eyebrow: string;
  title: string;
  puntos: number;
  /** «7 de 10», and the hours left when the rival is the one playing. */
  puntosLabel: string;
  fraction: number;
  href: string;
  /** What a screen reader hears for the whole notice. */
  label: string;
};

export type Aviso =
  | ({ kind: "turno"; boton: string } & AvisoReto)
  | ({ kind: "espera" } & AvisoReto)
  | { kind: "tanda"; eyebrow: string; title: string; line: string; boton: string; href: string; posters: string[]; label: string };

const retosLabel = (count: number) => `${count} retos`;

/** One notice or none: Tu turno, then Le toca al rival, then the tanda of the day when nothing of it is played. */
export const avisoOf = ({ teToca, espera, tanda, now }: { teToca: TeTocaItem[]; espera: EsperaItem[]; tanda: TandaPendiente | null; now: Date }): Aviso | null => {
  const first = teToca[0];
  if (first) {
    const puntos = puntosDeDiez(first.juego, first.fromScore);
    const left = remainingLabel(first.expiresAt, now);
    const boton = first.started ? "Seguir" : "Responder";
    const eyebrow = teToca.length === 1 ? `Tu turno · ${left}` : `${retosLabel(teToca.length)} · ${left}`;
    return {
      kind: "turno",
      initial: first.initial,
      juego: first.juego,
      eyebrow,
      title: `${first.fromName} · ${JUEGO_CORTO[first.juego]}`,
      puntos,
      puntosLabel: `${puntos} de 10`,
      fraction: remainingFraction(first.expiresAt, now),
      boton,
      href: retoPath(first.retoId),
      label: `${first.fromName} te retó a ${RETO_JUEGOS[first.juego].name}. Hizo ${puntos} de 10. ${eyebrow}. ${boton}`,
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
      eyebrow: espera.length === 1 ? `Le toca a ${waiting.toName}` : `Esperando ${retosLabel(espera.length)}`,
      title: `Tu reto · ${JUEGO_CORTO[waiting.juego]}`,
      puntos,
      puntosLabel: `${puntos} de 10 · ${left}`,
      fraction: remainingFraction(waiting.expiresAt, now),
      href: retoPath(waiting.retoId),
      label: `Le toca a ${waiting.toName} en tu reto de ${RETO_JUEGOS[waiting.juego].name}. Hiciste ${puntos} de 10. Le quedan ${left}`,
    };
  }
  if (tanda && tanda.answered === 0) {
    const line = `De ${tanda.epoch.from} a ${tanda.epoch.to}`;
    return {
      kind: "tanda",
      eyebrow: "La tanda de hoy",
      title: "Cinco cartas nuevas",
      line,
      boton: "Jugar",
      href: TANDA_PATH,
      posters: (tanda.posters ?? []).slice(0, 3),
      label: `La tanda de hoy: cinco cartas nuevas. ${line}. Jugar`,
    };
  }
  return null;
};

// ---------------------------------------------------------------------------
// «Hoy»: the tickets
// ---------------------------------------------------------------------------

export type BoletoTono = "fresh" | "ok" | "quiet";

export type Boleto = {
  id: "tanda" | "diaria" | "estreno";
  /** «Diaria», «En cines»: the small label over the image. */
  categoria: string;
  name: string;
  /** One line under the name: «De 1985 a 1999», «Te faltan 2», the film that opens today. */
  linea: string;
  /** «Nueva», «3 de 5», «Hecha», «A medias», «Hoy». */
  estado: string;
  tono: BoletoTono;
  /** What tapping does, for the accessible name: «Jugar», «Seguir», «Ver la ficha». */
  accion: string;
  href: string;
  posters: string[];
  /** The game's drawing when there are no posters (see `GameGlyph`). */
  glyph: string;
  /** Something to do: the arrow is lit. */
  activo: boolean;
};

/** What each daily asks, in the few words a ticket has room for. */
const DIARIA_CORTA: Record<string, string> = {
  mayor: "¿Cuál tiene mejor nota?",
  detalle: "Un recorte, seis pasos",
  linea: "Ocho películas a su año",
  reparto: "Adivina por el reparto",
  cuadricula: "Nueve intentos",
};

export const tandaChip = (answered: number, total: number) =>
  total === 0 || answered === 0 ? "Nueva" : answered >= total ? "Hecha" : `${answered} de ${total}`;

export type BoletosInput = {
  tanda: { answered: number; total: number; posters: string[]; epoch?: { from: number; to: number } };
  /** Today's daily: the one still to play (half-played first), or the first one once all are played. */
  diaria: (AhoraDiaria & { posters: string[] }) | null;
  /** Today's premiere in Mexican theatres, when there is one. */
  estreno: { tmdbId: number; name: string; posterPath: string | null } | null;
};

export const boletosOf = ({ tanda, diaria, estreno }: BoletosInput): Boleto[] => {
  const tandaDone = tanda.total > 0 && tanda.answered >= tanda.total;
  const tandaStarted = tanda.answered > 0 && !tandaDone;
  const left = tanda.total - tanda.answered;
  const out: Boleto[] = [
    {
      id: "tanda",
      categoria: "Diaria",
      name: "La tanda",
      linea: tandaDone ? "Vuelve mañana" : tandaStarted ? (left === 1 ? "Te falta 1" : `Te faltan ${left}`) : tanda.epoch ? `De ${tanda.epoch.from} a ${tanda.epoch.to}` : "Cinco cartas",
      estado: tandaChip(tanda.answered, tanda.total),
      tono: tandaDone ? "ok" : "fresh",
      accion: tandaDone ? "Ver" : tandaStarted ? "Seguir" : "Jugar",
      href: TANDA_PATH,
      posters: tanda.posters.slice(0, 5),
      glyph: "tanda",
      activo: !tandaDone,
    },
  ];
  if (diaria) {
    const played = diaria.state === "played";
    out.push({
      id: "diaria",
      categoria: "Diaria",
      name: diaria.name,
      linea: played ? "Vuelve mañana" : diaria.state === "half" ? "Sigue donde ibas" : (DIARIA_CORTA[diaria.id] ?? "La de hoy"),
      estado: played ? "Hecha" : diaria.state === "half" ? "A medias" : "Nueva",
      tono: played ? "ok" : "fresh",
      accion: played ? "Ver resultado" : diaria.state === "half" ? "Seguir" : "Jugar",
      href: diaria.href,
      posters: diaria.posters.slice(0, 3),
      glyph: diaria.id,
      activo: !played,
    });
  }
  if (estreno) {
    out.push({
      id: "estreno",
      categoria: "En cines",
      name: "Estreno de hoy",
      linea: estreno.name,
      estado: "Hoy",
      tono: "quiet",
      accion: "Ver la ficha",
      href: `/titulos/tmdb/pelicula/${estreno.tmdbId}`,
      posters: estreno.posterPath ? [estreno.posterPath] : [],
      glyph: "cine",
      activo: false,
    });
  }
  return out;
};
