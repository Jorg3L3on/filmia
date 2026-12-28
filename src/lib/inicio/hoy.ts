import { TANDA_PATH } from "@/lib/juegos/core";
import { retoPath, RETO_JUEGOS, RETO_MS, type RetoJuegoId } from "@/lib/juegos/retos/core";
import type { AhoraDiaria } from "@/lib/juegos/portada-ahora";
import { mejorEditHref } from "@/lib/inicio/mejor";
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
  // A reto lives 48 hours: a later date is bad data, never «26632 h» on screen.
  const ms = Math.min(RETO_MS, Math.max(0, expiresAt.getTime() - now.getTime()));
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
  /** One short line under the name: «De 1985 a 1999», «Te faltan 2», «Se estrena hoy». */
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
  mayor: "Tu racha de hoy",
  detalle: "Seis pasos",
  linea: "Ocho películas",
  reparto: "Por su reparto",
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
      name: estreno.name,
      linea: "Se estrena hoy",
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

// ---------------------------------------------------------------------------
// «Las diarias de hoy» (FIL-I85-6)
// ---------------------------------------------------------------------------

/** A daily as Inicio reads it: its state for this person and, once played, the score to show. */
export type DiariaHoy = AhoraDiaria & { resultado?: string };

export type DiariaFicha = { id: string; name: string; href: string; tono: "half" | "ok" | "new"; estado: string; label: string };

export type Diarias = {
  /** «Te falta terminar una. Cierran en 9 h 12 min». */
  line: string;
  done: number;
  total: number;
  /** The one left half played first, then the new ones, then what is done. */
  fichas: DiariaFicha[];
};

const ORDER = { half: 0, new: 1, played: 2 } as const;
const NUMERO = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete"];
const numero = (count: number) => NUMERO[count] ?? String(count);

/** The day's dailies already launched, or null when there is none. `cierran` is the time left: «9 h 12 min». */
export const diariasOf = (diarias: readonly DiariaHoy[], cierran: string): Diarias | null => {
  if (diarias.length === 0) return null;
  const done = diarias.filter((diaria) => diaria.state === "played").length;
  const half = diarias.filter((diaria) => diaria.state === "half").length;
  const left = diarias.length - done;
  const line =
    left === 0
      ? `Jugaste ${diarias.length === 1 ? "la de hoy" : `las ${numero(diarias.length)}`}. Vuelven en ${cierran}`
      : half > 0 && left === half
        ? `Te falta terminar ${numero(half)}. Cierran en ${cierran}`
        : half > 0
          ? `Te faltan ${numero(left)} (${numero(half)} a medias). Cierran en ${cierran}`
        : `${left === 1 ? "Te falta una" : `Te faltan ${numero(left)}`}. Cierran en ${cierran}`;
  const fichas = [...diarias]
    .sort((a, b) => ORDER[a.state] - ORDER[b.state])
    .map((diaria): DiariaFicha => {
      const estado = diaria.state === "played" ? (diaria.resultado ?? "Hecha") : diaria.state === "half" ? "A medias" : "Nueva";
      return {
        id: diaria.id,
        name: diaria.name,
        href: diaria.href,
        tono: diaria.state === "played" ? "ok" : diaria.state,
        estado,
        label: `${diaria.name}. ${estado}. ${diaria.state === "played" ? "Ver resultado" : diaria.state === "half" ? "Seguir" : "Jugar"}`,
      };
    });
  return { line, done, total: diarias.length, fichas };
};

// ---------------------------------------------------------------------------
// «Para empezar» (FIL-I85-6): the three first steps of an account that has just arrived
// ---------------------------------------------------------------------------

export type Paso = { n: number; title: string; line: string; href: string; done: boolean };
export type Empezar = { eyebrow: string; pasos: Paso[] };

/**
 * Shown while the account is new: no platforms yet, or neither a top of the year nor a tanda ever
 * played. `marked`: a film of that year is already seen, as the Bienvenida asks (FIL-144): the step is
 * done, though there is no top yet. Once someone plays or builds a top they are no longer new and it goes away.
 */
export const empezarOf = ({ platforms, year, hasTop, marked = false, tandaEver }: { platforms: string; year: number; hasTop: boolean; marked?: boolean; tandaEver: boolean }): Empezar | null => {
  const hasPlatforms = platforms !== "";
  if (hasPlatforms && (hasTop || tandaEver)) return null;
  const pasos: Paso[] = [
    { n: 1, title: "Elige tus plataformas", line: hasPlatforms ? `Listo: ${platforms}` : "Para mostrarte solo lo que puedes ver", href: "/perfil#plataformas", done: hasPlatforms },
    { n: 2, title: `Marca lo mejor de ${year}`, line: hasTop ? "Listo: ya tienes tu top" : marked ? "Listo: ya marcaste las que viste" : `Toca las que viste en ${year}`, href: mejorEditHref(year), done: hasTop || marked },
    { n: 3, title: "Juega tu primera tanda", line: tandaEver ? "Listo: ya jugaste" : "Cinco cartas: ¿la viste?, ¿te gustó?", href: TANDA_PATH, done: tandaEver },
  ];
  return { eyebrow: `Para empezar · ${pasos.filter((paso) => paso.done).length} de ${pasos.length}`, pasos };
};

// ---------------------------------------------------------------------------
// One door per thing (FIL-88)
// ---------------------------------------------------------------------------

/** Whether «Para empezar» still asks for the step that opens `href`. */
export const empezarPide = (empezar: Empezar | null, href: string) => empezar?.pasos.some((paso) => paso.href === href && !paso.done) ?? false;

/**
 * Inicio invites to each thing once (FIL-88): a new account saw the tanda three times in a row
 * (its step in «Para empezar», the notice and the ticket in «Hoy»). «Para empezar» wins, then the
 * notice, then «Hoy». Today's daily is not a ticket while «Las diarias de hoy» lists them all (FIL-89):
 * when those could not be read, it stays in «Hoy». Once today's tanda is done, «Hoy» goes away
 * altogether: there is nothing left in it to do today.
 */
export const sinRepetir = ({ empezar, aviso, boletos, diarias = null }: { empezar: Empezar | null; aviso: Aviso | null; boletos: Boleto[] | null; diarias?: Diarias | null }) => {
  const tandaEnEmpezar = empezarPide(empezar, TANDA_PATH);
  const avisoSolo = tandaEnEmpezar && aviso?.kind === "tanda" ? null : aviso;
  const tandaArriba = tandaEnEmpezar || avisoSolo?.kind === "tanda";
  const repetido = (boleto: Boleto) => (boleto.id === "tanda" && tandaArriba) || (boleto.id === "diaria" && diarias !== null);
  const tandaHecha = boletos?.some((boleto) => boleto.id === "tanda" && boleto.tono === "ok") ?? false;
  if (tandaHecha) {
    return { aviso: avisoSolo, boletos: [] };
  }
  return { aviso: avisoSolo, boletos: boletos ? boletos.filter((boleto) => !repetido(boleto)) : boletos };
};
