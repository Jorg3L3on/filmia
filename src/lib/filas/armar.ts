import type { TitleKind } from "@/db/enums";
import { averageStars, hasHistory, historyLabel } from "@/lib/cine-people";
import { decadaLabel, GENEROS, mejoresDe, nombreCorto } from "@/lib/filas/nombres";
import type { Cara, Cercania, Fila, Senal } from "@/lib/filas/types";

/**
 * Para ti's rows, decided here and nowhere else. Pure: the catalog, the library and what the person
 * said about each theme come in; the rows, in order, come out. Three rules keep it lively:
 * about seven rows in ten are the person's own, two are close and one is a surprise; a title does
 * not come back within twelve rows; two rows about the same thing never touch.
 */

export type Persona = { id: number; name: string; role: "director" | "cast"; profilePath: string | null };

export type Candidata = {
  id: string;
  key: string;
  kind: TitleKind;
  name: string;
  year: number | null;
  posterPath: string | null;
  runtimeMinutes: number | null;
  imdb: number | null;
  votes: number | null;
  /** Rotten Tomatoes or Metacritic, 0–100, when IMDb has nothing. */
  critics: number | null;
  genres: number[];
  people: Persona[];
  /** 0–1: how much it looks like what the person liked; null when we cannot tell yet. */
  taste: number | null;
  since: Date | null;
};

export type Vista = {
  id: string;
  key: string;
  name: string;
  kind: TitleKind;
  posterPath: string | null;
  /** 1–10, stars or «me gustó». */
  rating: number | null;
  /** Only the stars the person gave: what a row may show as theirs. */
  stars: number | null;
  at: Date;
  genres: number[];
  people: Persona[];
};

export type Ruta = { estreno: NonNullable<Fila["estreno"]>; title: string; ids: string[]; unseen: number };

export type Insumos = {
  now: Date;
  /** YYYY-MM-DD in Mexico: the order moves a little from day to day, never within one. */
  day: string;
  kind: "all" | TitleKind;
  catalogo: readonly Candidata[];
  vistas: readonly Vista[];
  senales: readonly Senal[];
  /** TMDB's «people who liked X»: catalog keys, best first, by seed key. */
  parecidas?: ReadonlyMap<string, readonly string[]>;
  /** TMDB filmographies: catalog keys by person id. */
  filmografias?: ReadonlyMap<number, readonly string[]>;
  rutas?: readonly Ruta[];
  vetas?: ReadonlyArray<{ id: string; name: string; genres: number[]; directors: string[]; decades: number[] }>;
  antojos?: ReadonlyArray<{ id: string; label: string; ids: string[] }>;
  listas?: ReadonlyArray<{ slug: string; name: string; ids: string[] }>;
};

export const FILAS_MAX = 90;
export const POR_FILA = 24;
/** What the opened row adds after the covers of the rail. */
export const EN_ABIERTA = 60;
/** A row that keeps its promise shows at least this many covers. */
export const MIN_FILA = 8;
/** When the catalog runs dry the last rows may be this short, instead of ending the page early. */
const MIN_CORTA = 4;
const MIN_PERSONA = 3;
export const SIN_REPETIR = 12;
const DIA = 24 * 60 * 60 * 1000;
const PREGUNTAS = 3;
const ESCASAS: ReadonlySet<string> = new Set(["director", "actor", "antojo", "lista", "grandes"]);

/** Most watched: enough of their work, and not someone the person rates low. */
const ACTOR_MIN_SEEN = 5;
const ACTOR_MIN_AVG = 6;

/** Of every ten rows: seven of theirs, two close, one surprise. */
export const RITMO: readonly Cercania[] = ["mia", "mia", "cerca", "mia", "mia", "sorpresa", "mia", "mia", "cerca", "mia"];

/** A steady number in 0–1 from some text: the day's small shuffle. */
export const azar = (text: string) => {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
};

/** 0–1. Few votes pull towards the middle: a 9.8 from forty people is not a masterpiece. */
export const calidad = (title: Pick<Candidata, "imdb" | "votes" | "critics">) => {
  if (title.imdb != null) {
    const votes = title.votes ?? 0;
    const mean = (title.imdb * votes + 6.4 * 3000) / (votes + 3000);
    return Math.min(1, Math.max(0, (mean - 5) / 4));
  }
  return title.critics != null ? Math.min(0.75, title.critics / 130) : 0.25;
};

type Historia = Persona & { seen: number; avg: number | null; stars: number | null };

/** Everyone in what the person watched, with how many and how well rated. */
export const historias = (vistas: readonly Vista[]): Historia[] => {
  const byPerson = new Map<string, { persona: Persona; seen: number; sum: number; rated: number; stars: number[] }>();
  for (const vista of vistas) {
    const once = new Set<string>();
    for (const persona of vista.people) {
      const key = `${persona.role}:${persona.id}`;
      if (once.has(key)) continue;
      once.add(key);
      const entry = byPerson.get(key) ?? { persona, seen: 0, sum: 0, rated: 0, stars: [] };
      entry.seen++;
      if (vista.rating != null) {
        entry.sum += vista.rating;
        entry.rated++;
      }
      if (vista.stars != null) entry.stars.push(vista.stars);
      if (!entry.persona.profilePath && persona.profilePath) entry.persona = persona;
      byPerson.set(key, entry);
    }
  }
  return [...byPerson.values()].map(({ persona, seen, sum, rated, stars }) => ({ ...persona, seen, avg: rated > 0 ? sum / rated : null, stars: stars.length > 0 ? stars.reduce((all, one) => all + one, 0) / stars.length : null }));
};

/**
 * The people a row can be about: rated high (three seen, four stars, the rule Cine uses) or simply
 * the ones they watch most. Someone they rate low never gets a row, however many they have seen.
 */
export const suGente = (vistas: readonly Vista[]): Historia[] => {
  const all = historias(vistas);
  const loved = all.filter((one) => hasHistory({ seen: one.seen, avgRating: one.avg }));
  const most = all.filter((one) => one.role === "cast" && one.seen >= ACTOR_MIN_SEEN && (one.avg == null || one.avg >= ACTOR_MIN_AVG));
  const weight = (one: Historia) => Math.min(one.seen, 12) + (one.avg ?? 6) + (one.role === "director" ? 1.5 : 0);
  const seen = new Set<number>();
  return [...loved, ...most]
    .sort((a, b) => weight(b) - weight(a) || a.id - b.id)
    .filter((one) => (seen.has(one.id) ? false : (seen.add(one.id), true)));
};

type Borrador = Omit<Fila, "ids"> & {
  ids: string[];
  peso: number;
  min: number;
  /** Keeps its titles in the order given, seen ones included. */
  fija?: boolean;
};

export const armarFilas = (input: Insumos): Fila[] => {
  const { now, day, kind } = input;
  const year = Number(day.slice(0, 4));
  const fits = (title: { kind: TitleKind }) => kind === "all" || title.kind === kind;
  const seenIds = new Set(input.vistas.map((vista) => vista.id));
  const pool = input.catalogo.filter((title) => title.posterPath && fits(title) && !seenIds.has(title.id));
  const byKey = new Map(pool.map((title) => [title.key, title]));
  const score = new Map(pool.map((title) => [title.id, calidad(title) * 0.55 + (title.taste ?? 0.5) * 0.45 + azar(day + title.key) * 0.05]));
  const points = (title: Candidata) => score.get(title.id)!;
  const ranked = [...pool].sort((a, b) => points(b) - points(a) || (a.key < b.key ? -1 : 1));
  const movies = kind === "SERIES" ? ranked : ranked.filter((title) => title.kind === "MOVIE");
  const series = ranked.filter((title) => title.kind === "SERIES");
  const good = (title: Candidata, floor = 0.35) => calidad(title) >= floor;
  const idsOf = (titles: readonly Candidata[]) => titles.map((title) => title.id);
  const fromKeys = (keys: readonly string[]) => keys.flatMap((key) => byKey.get(key)?.id ?? []);

  // What the person said about each theme, and what is resting.
  const gusto = new Map(input.senales.map((senal) => [senal.key, senal.gusto]));
  const resting = new Set(input.senales.filter((senal) => senal.restUntil && senal.restUntil > now).map((senal) => senal.key));

  // The genres they like: how much of what they rated well each one takes.
  const liked = input.vistas.filter((vista) => vista.rating != null && vista.rating >= 7);
  const genreCount = new Map<number, number>();
  for (const vista of liked) for (const genre of new Set(vista.genres)) genreCount.set(genre, (genreCount.get(genre) ?? 0) + 1);
  const watchedCount = new Map<number, number>();
  for (const vista of input.vistas) for (const genre of new Set(vista.genres)) watchedCount.set(genre, (watchedCount.get(genre) ?? 0) + 1);
  const share = (genre: number) => (genreCount.get(genre) ?? 0) / Math.max(1, liked.length);
  const closeness = (genre: number): Cercania => (share(genre) >= 0.18 ? "mia" : input.vistas.length >= 12 && !watchedCount.has(genre) ? "sorpresa" : "cerca");

  const drafts: Borrador[] = [];
  const add = (draft: Omit<Borrador, "why" | "min"> & { why?: string | null; min?: number }) => drafts.push({ why: null, min: MIN_FILA, ...draft });

  // ── What opens the page ──
  const fresh = movies.filter((title) => title.year === year && (good(title, 0.2) || title.imdb == null));
  // In January the year has barely begun: the last one is still «this year's best».
  const bestYear = fresh.length >= MIN_FILA ? year : year - 1;
  for (const [back, at] of [bestYear, bestYear - 1, bestYear - 2].entries()) {
    const best = movies.filter((title) => title.year === at && good(title, back === 0 ? 0.2 : 0.4));
    add({ key: `ano:${at}`, familia: "ano", title: `Lo mejor de ${at}`, temas: ["familia:ano"], cercania: back === 0 ? "mia" : "cerca", ids: idsOf(best), peso: back === 0 ? 9 : 1.2 - back * 0.2 });
  }

  for (const [index, ruta] of (input.rutas ?? []).entries()) {
    if (kind === "SERIES" || ruta.unseen === 0) continue;
    add({ key: `ruta:${ruta.estreno.tmdbId}`, familia: "ruta", title: ruta.title, temas: [`ruta:${ruta.estreno.tmdbId}`, "familia:ruta"], cercania: "mia", ids: ruta.ids, peso: 4 - index * 0.8, min: 2, fija: true, estreno: ruta.estreno });
  }

  // ── Because of one title ──
  const seeds = liked.filter((vista) => (vista.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating! || b.at.getTime() - a.at.getTime());
  for (const [index, seed] of seeds.slice(0, 24).entries()) {
    const known = fromKeys(input.parecidas?.get(seed.key) ?? []);
    const seedGenres = new Set(seed.genres);
    const seedPeople = new Set(seed.people.map((persona) => persona.id));
    const alike = ranked
      .map((title) => {
        const shared = title.genres.filter((genre) => seedGenres.has(genre)).length;
        const union = new Set([...title.genres, ...seed.genres]).size;
        return { title, near: (union ? shared / union : 0) + (title.people.some((persona) => seedPeople.has(persona.id)) ? 0.35 : 0) };
      })
      .filter(({ title, near }) => near >= 0.6 && title.kind === seed.kind && good(title))
      .sort((a, b) => b.near + points(b.title) - (a.near + points(a.title)))
      .map(({ title }) => title.id);
    const ids = [...new Set([...known, ...alike])];
    // A different few lead each day, so the page is not always about the same five films.
    add({ key: `porque:${seed.key}`, familia: "porque", why: "Porque te gustó", title: seed.name, temas: [`porque:${seed.key}`, "familia:porque"], cercania: "mia", ids, peso: 3 - index * 0.06 + azar(day + seed.key) * 0.8, semilla: { key: seed.key, name: seed.name, posterPath: seed.posterPath } });
  }

  // ── Their people ──
  const people = suGente(input.vistas);
  const cara = (one: Historia): Cara => ({ id: one.id, name: one.name, short: nombreCorto(one.name), profilePath: one.profilePath, role: one.role });
  const shorts = new Map<string, number>();
  for (const one of people) shorts.set(nombreCorto(one.name), (shorts.get(nombreCorto(one.name)) ?? 0) + 1);
  if (people.length >= 3) {
    add({ key: "gente", familia: "gente", title: "Tu gente", temas: ["familia:gente"], cercania: "mia", ids: [], peso: 3, min: 0, gente: people.slice(0, 16).map(cara) });
  }
  for (const [index, one] of people.slice(0, 20).entries()) {
    const own = ranked.filter((title) => title.people.some((persona) => persona.id === one.id && persona.role === one.role));
    const ids = [...new Set([...idsOf(own), ...fromKeys(input.filmografias?.get(one.id) ?? [])])];
    const face = cara(one);
    const name = (shorts.get(face.short) ?? 0) > 1 ? face.name : face.short;
    const director = one.role === "director";
    add({
      key: `persona:${one.id}`,
      familia: director ? "director" : "actor",
      why: one.stars == null ? `${one.seen} vistas` : historyLabel({ seen: one.seen, stars: averageStars(one.stars) }),
      title: director ? `Te falta de ${name}` : `Más con ${name}`,
      temas: [`p:${one.id}`, "familia:gente"],
      cercania: "mia",
      ids,
      peso: 2.9 - index * 0.09 + azar(day + one.id) * 0.4,
      min: MIN_PERSONA,
      cara: face,
    });
  }

  // ── What they told us in words ──
  for (const [index, veta] of (input.vetas ?? []).entries()) {
    const wanted = new Set(veta.genres);
    if (wanted.size === 0) continue;
    const directors = new Set(veta.directors.map((name) => name.toLowerCase()));
    const match = ranked
      .map((title) => ({
        title,
        near: title.genres.filter((genre) => wanted.has(genre)).length / Math.min(2, wanted.size) + (title.people.some((persona) => directors.has(persona.name.toLowerCase())) ? 0.5 : 0) + (title.year && veta.decades.includes(Math.floor(title.year / 10) * 10) ? 0.2 : 0),
      }))
      .filter(({ title, near }) => near >= 1 && good(title))
      .sort((a, b) => Math.min(b.near, 1.7) + points(b.title) - (Math.min(a.near, 1.7) + points(a.title)))
      .map(({ title }) => title.id);
    add({ key: `veta:${veta.id}`, familia: "veta", title: veta.name, temas: [`veta:${veta.id}`, "familia:veta"], cercania: "mia", ids: match, peso: 2.4 - index * 0.1 });
  }
  const onlyPool = (ids: readonly string[]) => ids.filter((id) => score.has(id));
  for (const [index, antojo] of (input.antojos ?? []).slice(0, 4).entries()) {
    add({ key: `antojo:${antojo.id}`, familia: "antojo", why: "Se te antojó", title: antojo.label, temas: [`antojo:${antojo.id}`, "familia:antojo"], cercania: "mia", ids: onlyPool(antojo.ids), peso: 2.3 - index * 0.35, min: MIN_PERSONA, pedido: antojo.id });
  }
  for (const [index, lista] of (input.listas ?? []).entries()) {
    add({ key: `lista:${lista.slug}`, familia: "lista", why: "Lista que sigues", title: lista.name, temas: [`lista:${lista.slug}`, "familia:lista"], cercania: "cerca", ids: onlyPool(lista.ids), peso: 1.8 - index * 0.2, min: MIN_CORTA, lista: lista.slug });
  }

  // ── The catalog itself ──
  const known = ranked.filter((title) => (title.votes ?? 0) >= 150_000 && calidad(title) >= 0.72 && title.kind === (kind === "SERIES" ? "SERIES" : "MOVIE"));
  add({ key: "grandes", familia: "grandes", title: "Las grandes que te faltan", temas: ["familia:grandes"], cercania: "mia", ids: idsOf([...known].sort((a, b) => calidad(b) - calidad(a))).slice(0, 10), peso: 2.5 });
  if (kind === "all") add({ key: "series", familia: "series", title: "Series para clavarte", temas: ["familia:series"], cercania: "mia", ids: idsOf(series.filter((title) => good(title, 0.45))), peso: 2.35 });
  add({ key: "momento", familia: "momento", title: "Terminan antes de dormir", temas: ["familia:momento"], cercania: "mia", ids: idsOf(movies.filter((title) => title.kind === "MOVIE" && title.runtimeMinutes != null && title.runtimeMinutes >= 60 && title.runtimeMinutes <= 125 && good(title))), peso: 2.2 });
  const arrived = [...ranked].filter((title) => title.since && now.getTime() - title.since.getTime() <= 14 * DIA && now >= title.since);
  const week = arrived.filter((title) => now.getTime() - title.since!.getTime() <= 7 * DIA);
  add({ key: "nuevas", familia: "nuevas", title: week.length >= MIN_FILA ? "Llegaron esta semana" : "Recién llegadas", temas: ["familia:nuevas"], cercania: "mia", ids: idsOf(week.length >= MIN_FILA ? week : arrived), peso: 2.6, min: MIN_CORTA });
  add({ key: "joyas", familia: "mezcla", title: "Casi nadie las conoce", temas: ["familia:joyas"], cercania: "cerca", ids: idsOf(ranked.filter((title) => title.votes != null && title.votes >= 1500 && title.votes <= 40_000 && (title.imdb ?? 0) >= 7.2)), peso: 1.7 });
  add({ key: "clasicas", familia: "mezcla", title: "Clásicas que aguantan", temas: ["familia:clasicas"], cercania: "cerca", ids: idsOf(movies.filter((title) => title.year != null && title.year < 1980 && good(title, 0.5))), peso: 1.5 });

  const genres = [...new Set(pool.flatMap((title) => title.genres))].filter((genre) => GENEROS[genre]);
  const byShare = genres.sort((a, b) => share(b) - share(a) || a - b);
  for (const genre of byShare) {
    const near = closeness(genre);
    const base = near === "mia" ? 2.1 : near === "cerca" ? 1.5 : 1.6;
    const inGenre = movies.filter((title) => title.genres.includes(genre));
    const label = mejoresDe(genre, kind === "SERIES");
    const name = GENEROS[genre]!.nombre;
    const lift = share(genre) + azar(day + genre) * 0.35;
    if (label) add({ key: `genero:${genre}`, familia: near === "sorpresa" ? "sorpresa" : "genero", why: near === "sorpresa" ? "Salte de lo tuyo" : null, title: label, temas: [`g:${genre}`], cercania: near, ids: idsOf(inGenre.filter((title) => good(title, near === "sorpresa" ? 0.55 : 0.4))), peso: base + lift });
    if (kind === "all") {
      const serie = mejoresDe(genre, true);
      if (serie) add({ key: `series:${genre}`, familia: "series", title: serie, temas: [`g:${genre}`, "familia:series"], cercania: near, ids: idsOf(series.filter((title) => title.genres.includes(genre) && good(title))), peso: base - 0.5 + lift });
    }
    for (const decade of [1970, 1980, 1990, 2000, 2010, 2020]) {
      add({ key: `decada:${genre}:${decade}`, familia: "mezcla", title: `${name} de ${decadaLabel(decade)}`, temas: [`g:${genre}`, `d:${decade}`], cercania: near, ids: idsOf(inGenre.filter((title) => title.year != null && title.year >= decade && title.year < decade + 10 && good(title))), peso: base - 0.75 + azar(`${day}${genre}${decade}`) * 0.6 });
    }
    if (kind !== "SERIES") add({ key: `corta:${genre}`, familia: "mezcla", title: `${name} en hora y media`, temas: [`g:${genre}`, "familia:cortas"], cercania: near, ids: idsOf(inGenre.filter((title) => title.runtimeMinutes != null && title.runtimeMinutes >= 60 && title.runtimeMinutes <= 97 && good(title))), peso: base - 0.8 + azar(`${day}c${genre}`) * 0.5 });
    for (const other of byShare) {
      if (other <= genre || GENEROS[other]!.nombre === name) continue;
      const mixed: Cercania = near === "mia" || closeness(other) === "mia" ? "mia" : "cerca";
      add({ key: `par:${genre}:${other}`, familia: "mezcla", title: `${name} y ${GENEROS[other]!.nombre.toLowerCase()}`, temas: [`g:${genre}`, `g:${other}`], cercania: mixed, ids: idsOf(inGenre.filter((title) => title.genres.includes(other) && good(title))), peso: base - 0.95 + (share(genre) + share(other)) / 2 + azar(`${day}${genre}y${other}`) * 0.6 });
    }
  }
  for (const decade of [1980, 1990, 2000, 2010]) {
    add({ key: `lustro:${decade}`, familia: "mezcla", title: `Lo mejor de ${decadaLabel(decade)}`, temas: [`d:${decade}`], cercania: "cerca", ids: idsOf(movies.filter((title) => title.year != null && title.year >= decade && title.year < decade + 10 && good(title, 0.55))), peso: 1.4 + azar(`${day}l${decade}`) * 0.4 });
  }

  // «¿Ya la viste?»: famous ones we know nothing about. An answer teaches more than ten passes.
  const asked = ranked
    .filter((title) => title.kind === "MOVIE" && (title.votes ?? 0) >= 200_000 && !gusto.has(`preg:${title.key}`) && !resting.has(`preg:${title.key}`))
    .sort((a, b) => (b.votes ?? 0) * (0.7 + azar(day + b.key) * 0.6) - (a.votes ?? 0) * (0.7 + azar(day + a.key) * 0.6))
    .slice(0, PREGUNTAS);

  // ── The order ──
  const weightOf = (draft: Borrador) => draft.temas.reduce((sum, tema) => sum + (gusto.get(tema) ?? 0) * (tema.startsWith("familia:") ? 0.6 : 0.9), draft.peso);
  const waiting = drafts
    .filter((draft) => !draft.temas.some((tema) => resting.has(tema)) && !resting.has(draft.key))
    .map((draft) => ({ ...draft, peso: weightOf(draft) }))
    .sort((a, b) => b.peso - a.peso || (a.key < b.key ? -1 : 1));

  const filas: Fila[] = [];
  const lastAt = new Map<string, number>();
  let shown = 0;
  // A row about one person, one request or one list has few titles: the broad rows leave them alone
  // until it has had its turn. «Lo mejor del año» does not: the best of the year is what it is.
  const kept = new Map<string, string>();
  for (const draft of waiting.filter((one) => ESCASAS.has(one.familia) && one.ids.length <= POR_FILA).slice(0, 14)) {
    for (const id of draft.ids) if (!kept.has(id)) kept.set(id, draft.key);
  }
  const take = (draft: Borrador, min: number) => {
    if (draft.familia === "gente") return [];
    const free = draft.fija ? draft.ids : draft.ids.filter((id) => shown - (lastAt.get(id) ?? -Infinity) >= SIN_REPETIR);
    if (free.length < min) return null;
    if (draft.fija || draft.familia === "ano" || ESCASAS.has(draft.familia)) return free;
    const pending = new Set(waiting.map((one) => one.key));
    const loose = free.filter((id) => !pending.has(kept.get(id) ?? ""));
    return loose.length >= min ? loose : null;
  };
  const touches = (draft: Borrador) => {
    const near = filas.filter((fila) => fila.familia !== "pregunta").slice(-3);
    const last = near.at(-1);
    if (last?.familia === draft.familia && draft.familia !== "mezcla") return true;
    const own = draft.temas.filter((tema) => !tema.startsWith("familia:"));
    return near.some((fila) => fila.temas.some((tema) => own.includes(tema)));
  };
  const put = (index: number, ids: string[]) => {
    const [draft] = waiting.splice(index, 1);
    const { peso: _peso, min: _min, fija: _fija, ...fila } = draft!;
    void [_peso, _min, _fija];
    const rail = ids.slice(0, POR_FILA);
    const mas = ids.slice(POR_FILA, EN_ABIERTA);
    rail.forEach((id) => lastAt.set(id, shown));
    shown++;
    filas.push({ ...fila, ids: rail, ...(mas.length > 0 ? { mas } : {}) });
  };
  const next = (relaxed: boolean) => {
    const slot = RITMO[shown % RITMO.length]!;
    for (const strict of [true, false]) {
      for (let index = 0; index < waiting.length; index++) {
        const draft = waiting[index]!;
        if ((strict && draft.cercania !== slot) || touches(draft)) continue;
        const ids = take(draft, relaxed ? Math.min(draft.min, MIN_CORTA) : draft.min);
        if (!ids) continue;
        put(index, ids);
        return true;
      }
    }
    return false;
  };
  let question = 0;
  while (shown < FILAS_MAX && (next(false) || next(true))) {
    // After the sixth row, and then every nine: often enough to learn, never in the way.
    const due = shown === 6 || (shown > 6 && (shown - 6) % 9 === 0);
    const title = due ? asked[question] : undefined;
    if (!title) continue;
    question++;
    filas.push({ key: `preg:${title.key}`, familia: "pregunta", title: "¿Ya la viste?", why: null, temas: [`preg:${title.key}`], cercania: "mia", ids: [title.id] });
  }
  return filas;
};

