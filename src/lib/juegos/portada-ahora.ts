import { and, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { catalog, db, juegoRetos, juegoRondas } from "@/db";
import { MAYOR_ID, MAYOR_PATH } from "@/lib/juegos/mayor/core";
import { retoPath } from "@/lib/juegos/retos/core";
import type { TeTocaItem } from "@/lib/juegos/retos/store";

/**
 * What the big «Juega ahora» card on top of Extras offers (FIL-I76-2): a reto waiting for the
 * person; else the daily still to play (the half-played one first); else the day's close with the
 * countdown; and to someone who never played, a short invitation. One button, and real posters of
 * the game's round without giving away today's answer.
 */

/** A daily as the card sees it: where it opens and whether the person played it today. */
export type AhoraDiaria = {
  id: string;
  name: string;
  href: string;
  state: "new" | "half" | "played";
  /** Real posters of the game's round, when the page already has them. */
  posters?: string[];
};

export type AhoraInput = {
  /** Retos waiting for the person, oldest first. */
  teToca: TeTocaItem[];
  /** Today's dailies, in cartel order. */
  diarias: AhoraDiaria[];
  /** Whether the person ever finished a game in Extras. */
  everPlayed: boolean;
};

export type Ahora =
  | { kind: "reto"; retos: TeTocaItem[] }
  | { kind: "diaria"; diaria: AhoraDiaria }
  | { kind: "cerrado"; diarias: AhoraDiaria[] }
  | { kind: "primera"; diaria: AhoraDiaria | null };

/** The id of the game the card offers, so the lists below can leave it out. */
export const ahoraJuegoId = (ahora: Ahora): string | null =>
  ahora.kind === "diaria" || ahora.kind === "primera" ? (ahora.diaria?.id ?? null) : null;

export const juegaAhora = ({ teToca, diarias, everPlayed }: AhoraInput): Ahora => {
  if (teToca.length > 0) return { kind: "reto", retos: teToca };
  const pending = diarias.find((diaria) => diaria.state === "half") ?? diarias.find((diaria) => diaria.state === "new");
  if (!everPlayed) return { kind: "primera", diaria: pending ?? null };
  return pending ? { kind: "diaria", diaria: pending } : { kind: "cerrado", diarias };
};

export type AhoraBoton = { label: string; href: string };

/** The card's one button: Responder a reto (Seguir if already started), Jugar or Seguir a daily, or the free streak once the day is closed. */
export const ahoraBoton = (ahora: Ahora): AhoraBoton | null => {
  switch (ahora.kind) {
    case "reto": {
      const first = ahora.retos[0]!;
      return { label: first.started ? "Seguir" : "Responder", href: retoPath(first.retoId) };
    }
    case "diaria":
      return { label: ahora.diaria.state === "half" ? "Seguir" : "Jugar", href: ahora.diaria.href };
    case "primera":
      return ahora.diaria ? { label: "Jugar", href: ahora.diaria.href } : null;
    case "cerrado":
      return ahora.diarias.some((diaria) => diaria.id === MAYOR_ID) ? { label: "Jugar racha libre", href: MAYOR_PATH } : null;
  }
};

// ---------------------------------------------------------------------------
// Posters of a game's round
// ---------------------------------------------------------------------------

/** Dailies whose round is one film to guess: its poster is the answer. */
const GUESS_THE_FILM = new Set(["detalle", "reparto"]);

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const idsOf = (value: unknown) => (Array.isArray(value) ? value.flatMap((item) => strings([record(item).catalogId])) : []);

/** The films a daily's round stored, in order: none for a game without a film behind it (La cuadrícula). */
export const rondaFilmIds = (juego: string, content: unknown): string[] => {
  const round = record(content);
  if (juego === MAYOR_ID) return strings(round.sequence);
  if (juego === "linea") return idsOf(round.cards);
  if (juego === "detalle") return idsOf(round.posters);
  if (juego === "reparto") return strings([round.catalogId]);
  return [];
};

/** A round's posters may be shown: never a day to come, and never today's answer of a guess-the-film daily before the person played it. */
export const posterRondaAllowed = ({ juego, day, today, played }: { juego: string; day: string; today: string; played: boolean }) =>
  day < today || (day === today && (played || !GUESS_THE_FILM.has(juego)));

/** Posters of the latest round of `juego` that may be shown (today's when it exists), up to `limit`. */
export const loadRondaPosters = async (juego: string, today: string, played: boolean, limit = 3): Promise<string[]> => {
  const rondas = await db
    .select({ day: juegoRondas.day, content: juegoRondas.content })
    .from(juegoRondas)
    .where(and(eq(juegoRondas.juego, juego), lte(juegoRondas.day, today)))
    .orderBy(desc(juegoRondas.day))
    .limit(4);
  const ronda = rondas.find((row) => posterRondaAllowed({ juego, day: row.day, today, played }));
  const ids = ronda ? rondaFilmIds(juego, ronda.content) : [];
  if (ids.length === 0) return [];
  const films = await db
    .select({ id: catalog.id, posterPath: catalog.posterPath })
    .from(catalog)
    .where(and(inArray(catalog.id, ids.slice(0, 12)), isNotNull(catalog.posterPath)));
  const byId = new Map(films.map((film) => [film.id, film.posterPath!]));
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])).slice(0, limit);
};

/** The first two films of a Mayor o menor reto, for its card: the pair both people start with. The other games have none to show. */
export const loadRetoPosters = async (reto: Pick<TeTocaItem, "retoId" | "juego">): Promise<string[]> => {
  if (reto.juego !== MAYOR_ID) return [];
  const row = await db.query.juegoRetos.findFirst({ where: eq(juegoRetos.id, reto.retoId), columns: { content: true } });
  const ids = rondaFilmIds(MAYOR_ID, row?.content).slice(0, 2);
  if (ids.length === 0) return [];
  const films = await db.select({ id: catalog.id, posterPath: catalog.posterPath }).from(catalog).where(inArray(catalog.id, ids));
  return ids.flatMap((id) => films.find((film) => film.id === id)?.posterPath ?? []);
};

/** The card's posters: the offered daily's round; once the day is closed, one of each of today's rounds. A reto has none. */
export const loadAhoraPosters = async (ahora: Ahora, today: string): Promise<string[]> => {
  if (ahora.kind === "diaria" || ahora.kind === "primera") {
    const diaria = ahora.diaria;
    if (!diaria) return [];
    return diaria.posters?.length ? diaria.posters.slice(0, 3) : loadRondaPosters(diaria.id, today, diaria.state === "played");
  }
  if (ahora.kind === "cerrado") {
    const each = await Promise.all(ahora.diarias.map((diaria) => loadRondaPosters(diaria.id, today, true, 3)));
    const mixed: string[] = [];
    for (let index = 0; index < 3 && mixed.length < 3; index += 1) {
      for (const posters of each) if (posters[index] && mixed.length < 3 && !mixed.includes(posters[index]!)) mixed.push(posters[index]!);
    }
    return mixed;
  }
  return [];
};
