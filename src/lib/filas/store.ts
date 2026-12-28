import { and, count, desc, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { cache } from "react";
import { catalog, db, paraTiFilas, paraTiPedido, titles } from "@/db";
import type { Platform } from "@/db/enums";
import { scheduleAfterResponse } from "@/lib/after-response";
import { armarFilas } from "@/lib/filas/armar";
import { cargarInsumos } from "@/lib/filas/cargar";
import { loadSenales, type SenalGuardada } from "@/lib/filas/senales";
import { EMPEZAR_MIN, type Fila, type FilaTitulo, type FilaVista, type Filtro } from "@/lib/filas/types";
import { loadUserTaste } from "@/lib/gusto/store";
import { mexicoDay } from "@/lib/pide/day";
import { titleKeyOf } from "@/lib/pide/engine";
import { streamingPlatformsOf } from "@/lib/pide/match";
import { kindOfPrefs, scopeOfPrefs, type ParaTiPrefs } from "@/lib/pide/prefs";
import { loadPideSets } from "@/lib/pide/store";
import { isLegacyAmbient } from "@/lib/poster-ambient";
import { parseStoredWatchProviders } from "@/lib/watch-providers";

/**
 * Para ti's rows, stored in order per person. Opening the page reads them; making them (the slow
 * part) happens at night or after an answer is sent, never while the person waits, except the
 * first time. What was watched or dismissed since is taken out on every read.
 */

export const PAGINA = 6;
/** The library changes on every rating: the rows are made again at most this often. */
const REPOSO_MS = 30 * 60 * 1000;
const MIN_VISIBLE = 3;

export type Sets = Awaited<ReturnType<typeof loadPideSets>>;

export const filtroDe = (prefs: ParaTiPrefs, platforms: readonly Platform[]): Filtro => `${scopeOfPrefs(prefs, platforms.length > 0)}:${kindOfPrefs(prefs)}`;

export const loadSets = cache(loadPideSets);

/** Changes when something that decides the rows changes; the platforms go first, before the bar. */
const firmaDe = async (userId: string, sets: Sets, senales: readonly SenalGuardada[]) => {
  const [[own], [asked], taste] = await Promise.all([
    db.select({ n: count(), last: max(titles.updatedAt) }).from(titles).where(eq(titles.userId, userId)),
    db.select({ n: count(), last: max(paraTiPedido.updatedAt) }).from(paraTiPedido).where(eq(paraTiPedido.userId, userId)),
    loadUserTaste(userId),
  ]);
  const said = senales.filter((senal) => senal.gusto !== 0 || senal.restUntil).map((senal) => `${senal.key}${senal.gusto}${senal.restUntil?.getTime() ?? ""}`).sort().join();
  const never = taste.neverList.filter((entry) => entry.state === "confirmed").map((entry) => `${entry.type}${entry.value}`).sort().join();
  return `${sets.platforms.join()}|${own?.n}:${own?.last?.getTime() ?? 0}|${asked?.n}:${asked?.last?.getTime() ?? 0}|${said}|${never}`;
};

/** Makes the rows and stores them. */
export const rehacerFilas = async (userId: string, filtro: Filtro, now = new Date()): Promise<Fila[]> => {
  const [sets, senales, taste] = await Promise.all([loadPideSets(userId), loadSenales(userId), loadUserTaste(userId)]);
  const [scope, kind] = filtro.split(":") as ["mine" | "all", "all" | "MOVIE" | "SERIES"];
  const day = mexicoDay(now);
  const firma = await firmaDe(userId, sets, senales);
  const platforms = scope === "mine" && sets.platforms.length > 0 ? sets.platforms : null;
  const filas = armarFilas(await cargarInsumos({ userId, now, day, kind, platforms, excluded: sets.excluded, taste, senales }));
  const values = { day, firma, filas, createdAt: now };
  await db.insert(paraTiFilas).values({ userId, filtro, ...values }).onConflictDoUpdate({ target: [paraTiFilas.userId, paraTiFilas.filtro], set: values });
  return filas;
};

const guardadas = (userId: string, filtro: Filtro) => db.query.paraTiFilas.findFirst({ where: and(eq(paraTiFilas.userId, userId), eq(paraTiFilas.filtro, filtro)) });

/** The stored rows; stale ones are served as they are and made again once the answer is out. */
export const loadFilas = async (userId: string, filtro: Filtro, sets: Sets, senales: readonly SenalGuardada[], now = new Date()): Promise<Fila[]> => {
  const row = await guardadas(userId, filtro);
  if (!row) return rehacerFilas(userId, filtro, now);
  const firma = await firmaDe(userId, sets, senales);
  if (row.firma.split("|")[0] !== firma.split("|")[0]) return rehacerFilas(userId, filtro, now);
  if (row.day !== mexicoDay(now) || (row.firma !== firma && now.getTime() - row.createdAt.getTime() > REPOSO_MS)) {
    scheduleAfterResponse(async () => void (await rehacerFilas(userId, filtro, now).catch(() => undefined)));
  }
  return row.filas as Fila[];
};

/** Titles as a cover draws them, by catalog id. */
export const loadTitulos = async (userId: string, ids: readonly string[], sets: Sets): Promise<Map<string, FilaTitulo>> => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const [rows, own] = await Promise.all([
    db
      .select({
        id: catalog.id,
        tmdbId: catalog.tmdbId,
        kind: catalog.kind,
        name: catalog.name,
        year: catalog.year,
        posterPath: catalog.posterPath,
        ambient: catalog.posterAmbient,
        runtimeMinutes: catalog.runtimeMinutes,
        flatrate: sql<unknown>`${catalog.watchProvidersMx}->'flatrate'`,
      })
      .from(catalog)
      .where(inArray(catalog.id, unique)),
    db.select({ catalogId: titles.catalogId, watchedAt: titles.watchedAt, rating: titles.rating }).from(titles).where(and(eq(titles.userId, userId), inArray(titles.catalogId, unique))),
  ]);
  const mine = new Map(own.map((row) => [row.catalogId, row]));
  return new Map(
    rows.map(({ flatrate, ambient, ...row }) => {
      const key = titleKeyOf(row.kind, row.tmdbId);
      const offers = parseStoredWatchProviders({ link: null, flatrate: flatrate ?? [], rent: [], buy: [] });
      return [
        row.id,
        {
          ...row,
          key,
          ambient: ambient && !isLegacyAmbient(ambient) ? ambient : null,
          platform: streamingPlatformsOf(offers, sets.platforms)[0] ?? null,
          seen: mine.get(row.id)?.watchedAt != null,
          saved: sets.saved.has(key),
          rating: mine.get(row.id)?.rating ?? null,
        },
      ];
    }),
  );
};

const vestir = (fila: Fila, ids: readonly string[], titulos: ReadonlyMap<string, FilaTitulo>, sets: Sets): FilaVista => {
  const { ids: _ids, mas: _mas, temas: _temas, cercania: _cercania, ...rest } = fila;
  void [_ids, _mas, _temas, _cercania];
  const covers = ids.flatMap((id) => titulos.get(id) ?? []).filter((title) => title.posterPath && (fila.familia === "ruta" || !sets.excluded.has(title.key)));
  return { ...rest, titles: covers, total: covers.length };
};

const sirve = (fila: FilaVista) =>
  fila.familia === "gente" || (fila.familia === "ruta" ? fila.titles.some((title) => !title.seen) : fila.familia === "pregunta" ? fila.titles.length === 1 : fila.titles.length >= MIN_VISIBLE);

const descansa = (fila: Fila, senales: readonly SenalGuardada[], now: Date) =>
  senales.some((senal) => senal.restUntil && senal.restUntil > now && (senal.key === fila.key || fila.temas.includes(senal.key)));

export type PaginaDeFilas = { filas: FilaVista[]; fin: boolean };

/**
 * The next rows after the ones already on the page. By key and not by place: the stored rows may
 * have been made again while the person scrolls, and nothing must come twice.
 */
export const paginaDeFilas = async (userId: string, filtro: Filtro, shown: readonly string[], now = new Date(), size = PAGINA): Promise<PaginaDeFilas> => {
  const [sets, senales] = await Promise.all([loadSets(userId), loadSenales(userId)]);
  const known = new Set(shown);
  const waiting = (await loadFilas(userId, filtro, sets, senales, now)).filter((fila) => !known.has(fila.key) && !descansa(fila, senales, now) && !senales.some((senal) => fila.familia === "pregunta" && senal.key === fila.key));
  const filas: FilaVista[] = [];
  let at = 0;
  while (filas.length < size && at < waiting.length) {
    const batch = waiting.slice(at, at + size);
    at += batch.length;
    const titulos = await loadTitulos(userId, batch.flatMap((fila) => fila.ids), sets);
    for (const fila of batch) {
      const vista = vestir(fila, fila.ids, titulos, sets);
      if (sirve(vista)) filas.push(vista);
    }
  }
  return { filas, fin: at >= waiting.length };
};

/** Stored rows by key, in whichever filter they are; the newest copy of each. */
export const buscarFilas = async (userId: string, keys: readonly string[]): Promise<Fila[]> => {
  const wanted = new Set(keys);
  const rows = await db.select({ filas: paraTiFilas.filas }).from(paraTiFilas).where(eq(paraTiFilas.userId, userId)).orderBy(desc(paraTiFilas.createdAt));
  return rows.flatMap((row) => (row.filas as Fila[]).filter((fila) => wanted.delete(fila.key)));
};

export const buscarFila = async (userId: string, key: string): Promise<Fila | null> => (await buscarFilas(userId, [key]))[0] ?? null;

/** Rows already on the page, as they are now: what was watched, saved or answered since is gone or marked. */
export const filasDeNuevo = async (userId: string, keys: readonly string[], now = new Date()): Promise<FilaVista[]> => {
  const [filas, sets, senales] = await Promise.all([buscarFilas(userId, keys), loadSets(userId), loadSenales(userId)]);
  const awake = filas.filter((fila) => !descansa(fila, senales, now) && !senales.some((senal) => fila.familia === "pregunta" && senal.key === fila.key));
  const titulos = await loadTitulos(userId, awake.flatMap((fila) => fila.ids), sets);
  return awake.map((fila) => vestir(fila, fila.ids, titulos, sets)).filter(sirve);
};

/** The opened row: everything it has. */
export const filaAbierta = async (userId: string, key: string): Promise<FilaVista | null> => {
  const [fila, sets] = await Promise.all([buscarFila(userId, key), loadSets(userId)]);
  if (!fila) return null;
  const ids = [...fila.ids, ...(fila.mas ?? [])];
  return vestir(fila, ids, await loadTitulos(userId, ids, sets), sets);
};

const EMPEZAR_TITULOS = 30;

/** First day: the best-known films, to say which ones they liked. Null when the person already has a history. */
export const paraEmpezar = async (userId: string): Promise<FilaTitulo[] | null> => {
  const [seen] = await db.select({ n: count() }).from(titles).where(and(eq(titles.userId, userId), isNotNull(titles.watchedAt)));
  if ((seen?.n ?? 0) >= EMPEZAR_MIN) return null;
  const sets = await loadSets(userId);
  const known = await db
    .select({ id: catalog.id })
    .from(catalog)
    .where(and(eq(catalog.kind, "MOVIE"), isNotNull(catalog.posterPath), isNotNull(catalog.imdbVotes)))
    .orderBy(desc(catalog.imdbVotes), catalog.id)
    .limit(EMPEZAR_TITULOS * 2);
  const titulos = await loadTitulos(userId, known.map((row) => row.id), sets);
  const list = known.flatMap((row) => titulos.get(row.id) ?? []).filter((title) => !title.seen && !sets.excluded.has(title.key)).slice(0, EMPEZAR_TITULOS);
  return list.length >= EMPEZAR_MIN ? list : null;
};
