import { config as loadEnv } from "dotenv";

/**
 * FIL-I41-1 · Audit accounts for the user audit (walks, design review, security pass).
 *
 *   FILMIA_LOCAL_PG=1 \
 *   DATABASE_URL=postgresql://jorgeleon@localhost:5432/filmia_audit \
 *   DATABASE_URL_UNPOOLED=postgresql://jorgeleon@localhost:5432/filmia_audit \
 *   npm run db:seed:audit
 *
 * Three fictitious accounts (`*.test` addresses, no real people):
 * - Normal: ~40 titles (30 movies, 10 series), 15 watched and rated, 5 reviews, a diary over
 *   September and October 2026, platforms, two own lists (one shared with Pareja), Quiero ver
 *   with a pinned saved view, and «Avísame» on two upcoming premieres in Cine.
 * - Pareja: 15 titles, editor of Normal's shared list, which is their «Qué vemos juntos» room.
 * - Nueva: no titles and Bienvenida pending, for the sign-up / Elige 3 walk.
 * - Niña and Cinéfila (FIL-I65-1, `scripts/fixtures/lab-accounts.ts`): about 60 films each, half
 *   watched with stars and half saved, for trying Para ti locally.
 *
 * LOCAL ONLY: refuses any non-local host (and says so for neon.tech) before it imports the
 * database module. Idempotent: everything is looked up before it is written, so a second run
 * reports 0 writes. Shared `Catalog` rows are only inserted, never updated.
 */

import { LAB_ACCOUNTS, labGenres, labWatchedAt } from "./fixtures/lab-accounts";
import { BARBIE_CATALOG, BARBIE_TITLE_ID } from "./fixtures/barbie";
import type { ArrivalOrigin } from "../src/lib/recien-llego/origins";

loadEnv({ path: ".env.local" });
loadEnv();

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const assertLocalDatabase = () => {
  const urls = [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].filter(
    (value): value is string => Boolean(value),
  );
  if (urls.length === 0) {
    throw new Error("DATABASE_URL no está definida.");
  }
  for (const raw of urls) {
    const host = new URL(raw.replace(/^["']|["']$/g, "")).hostname.toLowerCase();
    if (host.endsWith("neon.tech")) {
      throw new Error(`Rechazado: ${host} es Neon. Este seed solo corre en el Postgres local.`);
    }
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Rechazado: ${host} no es local. Este seed solo corre en el Postgres local.`);
    }
    if (!new URL(raw).username) {
      throw new Error("La URL local necesita el usuario (postgresql://<usuario>@localhost:5432/<base>).");
    }
  }
};

type Platform =
  | "NETFLIX" | "PRIME" | "MAX" | "DISNEY" | "CLARO" | "APPLE" | "MUBI" | "PARAMOUNT"
  | "CRUNCHYROLL" | "VIX" | "PLUTO" | "AMCPLUS" | "CURIOSITY" | "LIONSGATE";
type Kind = "MOVIE" | "SERIES";
type SeriesStatus = "WATCHING" | "FINISHED" | "DROPPED";

type Film = {
  tmdbId: number;
  kind: Kind;
  name: string;
  originalName?: string;
  year: number;
  posterPath: string;
  /** TMDB genres, written only when the seed creates the Catalog row (FIL-I65-1). */
  genres?: Array<{ id: number; name: string }>;
};

const movie = (tmdbId: number, name: string, year: number, posterPath: string, originalName?: string): Film => ({
  tmdbId, kind: "MOVIE", name, year, posterPath, originalName,
});
const series = (tmdbId: number, name: string, year: number, posterPath: string, originalName?: string): Film => ({
  tmdbId, kind: "SERIES", name, year, posterPath, originalName,
});

// Real TMDB ids (checked against TMDB es-MX on 2026-11-05) so fichas render.
const F = {
  gladiator: movie(98, "Gladiador", 2000, "/p08mUnCktZ2opGihZTAn7OqzOoi.jpg", "Gladiator"),
  darkKnight: movie(155, "Batman: El caballero de la noche", 2008, "/vLFCrzI3V4kbze877tP1H7TqppL.jpg", "The Dark Knight"),
  interstellar: movie(157336, "Interestelar", 2014, "/oBvINgU5r10WHvG6VSopCOlWtJP.jpg", "Interstellar"),
  bladeRunner: movie(335984, "Blade Runner 2049", 2017, "/cOt8SQwrxpoTv9Bc3kyce3etkZX.jpg"),
  dune2: movie(693134, "Duna: Parte dos", 2024, "/6o5cJjA4srfvU52UKWaqPUuPPgl.jpg", "Dune: Part Two"),
  parasite: movie(496243, "Parásitos", 2019, "/j4AOjNlhvudYDijiT0lxeHAsPkk.jpg", "기생충"),
  budapest: movie(120467, "El Gran Hotel Budapest", 2014, "/1wk0vpNCX5T40KsGQKjfoDAhmJw.jpg", "The Grand Budapest Hotel"),
  madMax: movie(76341, "Mad Max: Furia en el camino", 2015, "/ixSuKuBnSfHmyzZbcWCywOKZ6Ho.jpg", "Mad Max: Fury Road"),
  johnWick: movie(245891, "Otro día para matar", 2014, "/mHJX5D5FKKoC0GWUAWFq2qJZrPv.jpg", "John Wick"),
  superbad: movie(8363, "Supercool", 2007, "/hx6sr6iMpqy2uxs7Gl6Kdq7jwLH.jpg", "Superbad"),
  northman: movie(639933, "El Hombre del Norte", 2022, "/x7qa0IaNE9BoXVUjk0x0i58ch1H.jpg", "The Northman"),
  inception: movie(27205, "El Origen", 2010, "/xgPGDEKkBrXhPaNmwIlf8e2RCMk.jpg", "Inception"),
  pulpFiction: movie(680, "Tiempos Violentos", 1994, "/sjb1KYPp57GhG96Sc6WJDddP3f7.jpg", "Pulp Fiction"),
  fightClub: movie(550, "El club de la pelea", 1999, "/bI0BhpswEApC0B17RhLZtRVPZiQ.jpg", "Fight Club"),
  matrix: movie(603, "Matrix", 1999, "/8rT9kG2EYkZpJmYCuTJNnPDEube.jpg", "The Matrix"),
  chihiro: movie(129, "El viaje de Chihiro", 2001, "/4TfZdXABpM0j0FIyRSUQDUXxVwV.jpg", "千と千尋の神隠し"),
  oppenheimer: movie(872585, "Oppenheimer", 2023, "/mJRUREPjTqqMEKwEiM2sdmIGngz.jpg"),
  barbie: movie(BARBIE_CATALOG.tmdbId, "Barbie", 2023, BARBIE_CATALOG.posterPath),
  everything: movie(545611, "Todo en todas partes al mismo tiempo", 2022, "/vbR5YirdyIQyLzWHALmdDAJshWC.jpg", "Everything Everywhere All at Once"),
  prestige: movie(1124, "El Gran Truco", 2006, "/6NHAZLR4AJhBAVU4qFzkucfyhVl.jpg", "The Prestige"),
  silence: movie(274, "El Silencio de los Inocentes", 1991, "/jrzX7TCmoD5gedFeqb1iB9sBaSn.jpg", "The Silence of the Lambs"),
  goodfellas: movie(769, "Buenos Muchachos", 1990, "/nocvbyxKR5b1vxagy46SfEiMK3P.jpg", "GoodFellas"),
  godfather: movie(238, "El Padrino", 1972, "/ApiEfzSkrqS4m1L5a2GwWXzIiAs.jpg", "The Godfather"),
  departed: movie(1422, "Los Infiltrados", 2006, "/x8bBjXbVS7V7r5g2PPCUpkHuL7M.jpg", "The Departed"),
  truman: movie(37165, "Truman Show: Historia de una Vida", 1998, "/az3nrwaVQ2fmDh4sstY1vejuo4M.jpg", "The Truman Show"),
  getOut: movie(419430, "¡Huye!", 2017, "/s0BriSYHEOIypAM0ZhUIQUOr3HE.jpg", "Get Out"),
  poorThings: movie(792307, "Pobres Criaturas", 2023, "/xbfzQ7Q7qmDUf50eZH8C57Ygx6n.jpg", "Poor Things"),
  anatomy: movie(915935, "Anatomía de una Caída", 2023, "/31MkIlfEaQ5vopz5lulP96xbZyU.jpg", "Anatomie d'une chute"),
  yTuMama: movie(1391, "Y tu mamá también", 2001, "/oLl2f0r3c6WMhXv6hYOyjQj4LGU.jpg"),
  fauno: movie(1417, "El laberinto del fauno", 2006, "/cxVlgYbn1GAdVhuBjM2jFiavfRp.jpg"),
  roma: movie(426426, "Roma", 2018, "/veWGVw33lnifG10fpkz3QmimVaI.jpg"),
  amoresPerros: movie(55, "Amores perros", 2000, "/uoObXx53SjSLLtAavMSIe02zizs.jpg"),
  laLaLand: movie(313369, "La La Land: Una historia de amor", 2016, "/2aBAqu6f0fBpr47gDI6Fje56sCn.jpg", "La La Land"),
  amelie: movie(194, "Amélie", 2001, "/mYvUib00miJWxWkiXhy3QnrCj96.jpg", "Le Fabuleux Destin d'Amélie Poulain"),
  pride: movie(4348, "Orgullo y Prejuicio", 2005, "/oixzLjpyaLagLa8UREts1NiHr6F.jpg", "Pride & Prejudice"),
  tangled: movie(38757, "Enredados", 2010, "/z5kvXWek4smCyeWBDJQkT5sLc9T.jpg", "Tangled"),
  up: movie(14160, "Up: Una Aventura de Altura", 2009, "/vSdpOU6rDK7IpmOD7iAvlZdMUCc.jpg", "Up"),
  wallE: movie(10681, "WALL·E", 2008, "/m3gKwcubqhN8J7pLcMcCDY1YJLJ.jpg"),
  breakingBad: series(1396, "Breaking Bad", 2008, "/anFx9aTOOYqgS3v7x3R84Kz67ly.jpg"),
  lastOfUs: series(100088, "The Last of Us", 2023, "/tNQWO6cNzQYCyvw36mUcAQQyf5F.jpg"),
  severance: series(95396, "Severance", 2022, "/1sylo2yeVyJ8KMZgcZLSopR66DA.jpg"),
  thrones: series(1399, "Juego De Tronos", 2011, "/6eEYfJtcJQ6e6J2lzkgzUDShR6V.jpg", "Game of Thrones"),
  stranger: series(66732, "Stranger Things", 2016, "/AsPD90QEQsIAtSxfSjV3fN7XFpt.jpg"),
  bear: series(136315, "El Oso", 2022, "/5TZnk9ryzfcNlsCOghURfZsBong.jpg", "The Bear"),
  saul: series(60059, "Better Call Saul", 2015, "/fC2HDm5t0kHl7mTm7jxMR31b7by.jpg"),
  succession: series(76331, "Succession", 2018, "/xyHasySw0HQ4ndRWHvrpRTAsWXd.jpg"),
  chernobyl: series(87108, "Chernobyl", 2019, "/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg"),
  dragon: series(94997, "La casa del dragón", 2022, "/szyVpg9K3LL5s8VFAGkXzlxgZUk.jpg", "House of the Dragon"),
  dark: series(70523, "Dark", 2017, "/gw8ZlIXEg6SIx3FgMEQqmBkPYKV.jpg"),
  shogun: series(126308, "Shōgun", 2024, "/uIoDvVOQaKjSfz2oihkVS8M7l1v.jpg"),
} satisfies Record<string, Film>;

/** Upcoming MX premieres (TMDB release type 3, as of 2026-11-05) for Cine «Avísame». */
const PREMIERES: Array<{ film: Film; mxReleaseDate: string; popularity: number }> = [
  { film: movie(1400336, "La nueva Focker", 2026, "/iU2XxFhMxC5Z2gOPASkRmtuDjJQ.jpg"), mxReleaseDate: "2026-11-26", popularity: 10 },
  { film: movie(1110034, "Kraken: Terror en lo profundo", 2026, "/r0GXlZdBXakqBg9lNoLiMeW5AUc.jpg"), mxReleaseDate: "2026-12-31", popularity: 51 },
];

/** A personal entry. `day` is a 2026 date `MM-DD`: the diary entry. */
type Entry = {
  film: Film;
  day?: string;
  rating?: number;
  review?: string;
  platform?: Platform;
  seriesStatus?: SeriesStatus;
  seriesSeason?: number;
};

type Account = {
  id: string;
  email: string;
  password: string;
  name: string;
  onboarded: boolean;
  platforms: Platform[];
  entries: Entry[];
  /** Quiero ver, in order, with an optional queue note. */
  queue: Array<{ film: Film; note?: string }>;
};

// Test passwords live here only (never in Plania, PRs or chat). Local DB only.
/**
 * FIL-IDEA36 · «Recién llegó» sample: titles Normal has not watched, stamped as arriving on one of
 * Normal's platforms 0–13 days before the seed runs (the 14-day window), so the full page and
 * Hoy's marquee have rows. More than 12, to show «Ver las N» and «Ver 12 más».
 */
const RECIEN_LLEGO_SAMPLE: Array<{ film: Film; platform: "NETFLIX" | "PRIME" | "MAX" | "DISNEY"; daysAgo: number }> = [
  // A premiere (this year): shown first and marked «Estreno».
  {
    film: movie(1439930, "The Punisher: La última muerte", 2026, "/qkyqQqQN8HAkLezR6xWTYzz6Icv.jpg", "The Punisher: One Last Kill"),
    platform: "DISNEY",
    daysAgo: 2,
  },
  { film: F.shogun, platform: "DISNEY", daysAgo: 0 },
  { film: F.poorThings, platform: "DISNEY", daysAgo: 1 },
  { film: F.barbie, platform: "MAX", daysAgo: 1 },
  { film: F.bladeRunner, platform: "NETFLIX", daysAgo: 2 },
  { film: F.northman, platform: "PRIME", daysAgo: 2 },
  { film: F.dark, platform: "NETFLIX", daysAgo: 4 },
  { film: F.departed, platform: "MAX", daysAgo: 5 },
  { film: F.saul, platform: "NETFLIX", daysAgo: 6 },
  { film: F.interstellar, platform: "PRIME", daysAgo: 7 },
  { film: F.succession, platform: "MAX", daysAgo: 8 },
  { film: F.godfather, platform: "PRIME", daysAgo: 9 },
  { film: F.dragon, platform: "MAX", daysAgo: 10 },
  { film: F.wallE, platform: "DISNEY", daysAgo: 11 },
  { film: F.stranger, platform: "NETFLIX", daysAgo: 12 },
  { film: F.prestige, platform: "PRIME", daysAgo: 13 },
];

/**
 * FIL-IDEA42 · a big day: 30 arrivals on day 3, as the daily platform crawl will find them, so
 * Recién llegó's «Ver los 30 de este día» has something to open. Cinéfila's films (real TMDB ids),
 * spread over the four sample platforms; none is in Normal's library.
 */
const RECIEN_LLEGO_BIG_DAY = 3;
const RECIEN_LLEGO_BIG_DAY_SAMPLE: Array<{ film: Film; platform: "NETFLIX" | "PRIME" | "MAX" | "DISNEY" }> = (() => {
  const taken = new Set([...Object.values(F), ...RECIEN_LLEGO_SAMPLE.map((sample) => sample.film)].map((film) => film.tmdbId));
  const cinefila = LAB_ACCOUNTS[LAB_ACCOUNTS.length - 1];
  const platforms = ["NETFLIX", "PRIME", "MAX", "DISNEY"] as const;
  const films = cinefila.films.filter((film) => !taken.has(film.tmdbId)).slice(0, 30);
  if (films.length < 30) throw new Error(`Recién llegó: solo hay ${films.length} películas para el día grande.`);
  return films.map((film, index) => ({
    film: { tmdbId: film.tmdbId, kind: "MOVIE", name: film.name, originalName: film.originalName, year: film.year, posterPath: film.posterPath, genres: labGenres(film) },
    platform: platforms[index % platforms.length],
  }));
})();

/** TMDB provider ids the app matches for each sample platform (`STREAMING_PLATFORM_TMDB`). */
const SAMPLE_PROVIDER = {
  NETFLIX: { providerId: 8, name: "Netflix" },
  PRIME: { providerId: 119, name: "Amazon Prime Video" },
  MAX: { providerId: 1899, name: "Max" },
  DISNEY: { providerId: 337, name: "Disney Plus" },
} as const;

const NORMAL: Account = {
  id: "cmaudit0normal0000000001",
  email: "normal@auditoria.test",
  password: "auditoria-normal-2026",
  name: "Normal Auditoría",
  onboarded: true,
  platforms: ["NETFLIX", "PRIME", "MAX", "DISNEY"],
  entries: [
    // Watched and rated: 15 (11 movies, 4 series), diary across September and October 2026.
    { film: F.dune2, day: "09-03", rating: 9, platform: "MAX", review: "Enorme en todo: sonido, escala y ritmo. La segunda mitad es puro vértigo." },
    { film: F.parasite, day: "09-07", rating: 10, platform: "PRIME", review: "Cambia de género tres veces y nunca se cae. La escalera dice todo." },
    { film: F.madMax, day: "09-12", rating: 8, platform: "MAX" },
    { film: F.budapest, day: "09-14", rating: 8, platform: "DISNEY" },
    { film: F.johnWick, day: "09-20", rating: 7, platform: "PRIME" },
    { film: F.inception, day: "09-26", rating: 9, platform: "MAX" },
    { film: F.getOut, day: "09-28", rating: 8, platform: "NETFLIX", review: "Incómoda de la mejor manera. La segunda vez se ven todas las pistas." },
    { film: F.oppenheimer, day: "10-04", rating: 8, platform: "PRIME" },
    { film: F.everything, day: "10-10", rating: 9, platform: "PRIME" },
    { film: F.anatomy, day: "10-17", rating: 7, platform: "MAX", review: "El juicio está bien, pero lo mejor es la casa y el perro." },
    { film: F.roma, day: "10-24", rating: 9, platform: "NETFLIX" },
    { film: F.breakingBad, day: "09-18", rating: 10, platform: "NETFLIX", seriesStatus: "FINISHED", seriesSeason: 5 },
    { film: F.severance, day: "10-08", rating: 9, platform: "APPLE", seriesStatus: "WATCHING", seriesSeason: 2, review: "Rara, fría y adictiva. Me falta terminar la segunda temporada." },
    { film: F.bear, day: "10-21", rating: 8, platform: "DISNEY", seriesStatus: "WATCHING", seriesSeason: 3 },
    { film: F.chernobyl, day: "10-29", rating: 9, platform: "MAX", seriesStatus: "FINISHED", seriesSeason: 1 },
    // Started, not rated yet.
    { film: F.lastOfUs, platform: "MAX", seriesStatus: "WATCHING", seriesSeason: 1 },
    { film: F.thrones, platform: "MAX", seriesStatus: "DROPPED", seriesSeason: 6 },
    // Saved, only in a list.
    { film: F.yTuMama },
    { film: F.fauno },
    { film: F.amoresPerros },
  ],
  queue: [
    { film: F.bladeRunner, note: "Para una noche con buena pantalla" },
    { film: F.interstellar },
    { film: F.poorThings, note: "Me la recomendaron mucho" },
    { film: F.northman },
    { film: F.departed },
    { film: F.godfather, note: "Pendiente de toda la vida" },
    { film: F.goodfellas },
    { film: F.pulpFiction },
    { film: F.fightClub },
    { film: F.matrix },
    { film: F.chihiro },
    { film: F.prestige },
    { film: F.silence },
    { film: F.superbad, note: "Para reír sin pensar" },
    { film: F.truman },
    { film: F.gladiator },
    { film: F.laLaLand },
    { film: F.barbie },
    { film: F.stranger },
    { film: F.saul },
    { film: F.succession },
    { film: F.dark },
    { film: F.dragon },
  ],
};

const PAREJA: Account = {
  id: "cmaudit0pareja0000000001",
  email: "pareja@auditoria.test",
  password: "auditoria-pareja-2026",
  name: "Pareja Auditoría",
  onboarded: true,
  platforms: ["NETFLIX", "DISNEY", "APPLE"],
  // 12 rated (≥ AFFINITY_MIN_RATED, so «Qué vemos juntos» ranks), 8 of them seen with Normal on the same night.
  entries: [
    { film: F.dune2, day: "09-03", rating: 7, platform: "MAX" },
    { film: F.parasite, day: "09-07", rating: 9, platform: "PRIME" },
    { film: F.budapest, day: "09-14", rating: 10, platform: "DISNEY" },
    { film: F.inception, day: "09-26", rating: 7, platform: "MAX" },
    { film: F.getOut, day: "09-28", rating: 6, platform: "NETFLIX" },
    { film: F.laLaLand, day: "10-02", rating: 9, platform: "NETFLIX" },
    { film: F.amelie, day: "10-06", rating: 10, platform: "MUBI", review: "Mi película de domingo. Siempre funciona." },
    { film: F.everything, day: "10-10", rating: 8, platform: "PRIME" },
    { film: F.pride, day: "10-11", rating: 8, platform: "PRIME" },
    { film: F.up, day: "10-13", rating: 9, platform: "DISNEY" },
    { film: F.bear, day: "10-21", rating: 9, platform: "DISNEY", seriesStatus: "WATCHING", seriesSeason: 3 },
    { film: F.roma, day: "10-24", rating: 8, platform: "NETFLIX" },
    { film: F.stranger, platform: "NETFLIX", seriesStatus: "WATCHING", seriesSeason: 4 },
  ],
  queue: [
    { film: F.tangled },
    { film: F.wallE },
    { film: F.chihiro, note: "Con palomitas" },
  ],
};

const NUEVA: Account = {
  id: "cmaudit0nueva00000000001",
  email: "nueva@auditoria.test",
  password: "auditoria-nueva-2026",
  name: "Nueva Auditoría",
  onboarded: false,
  platforms: [],
  entries: [],
  queue: [],
};

/**
 * FIL-I82-4 · the admin test account, for photos of /admin in the test copy. It is admin only where
 * the copy's ADMIN_EMAILS names it (local env file), never in production.
 */
const ADMIN: Account = {
  id: "cmaudit0admin00000000001",
  email: "admin@auditoria.test",
  password: "auditoria-admin-2026",
  name: "Admin Auditoría",
  onboarded: true,
  platforms: ["NETFLIX", "PRIME"],
  entries: [],
  queue: [],
};

/** FIL-I65-1 · El laboratorio's fake accounts: watched films go to the diary, saved ones to Quiero ver. */
const LAB: Account[] = LAB_ACCOUNTS.map((account) => {
  const asFilm = (film: (typeof account.films)[number]): Film => ({
    tmdbId: film.tmdbId,
    kind: "MOVIE",
    name: film.name,
    originalName: film.originalName,
    year: film.year,
    posterPath: film.posterPath,
    genres: labGenres(film),
  });
  const watched = account.films.filter((film) => film.rating != null);
  return {
    id: account.id,
    email: account.email,
    password: account.password,
    name: account.name,
    onboarded: true,
    platforms: account.platforms,
    entries: watched.map((film, index) => ({ film: asFilm(film), day: labWatchedAt(index).toISOString().slice(5, 10), rating: film.rating! })),
    queue: account.films.filter((film) => film.rating == null).map((film) => ({ film: asFilm(film) })),
  };
});

/** Not created: for walking «Crear cuenta» from scratch. */
const REGISTRO_EMAIL = "registro@auditoria.test";

/** Normal's own lists. The first is shared with Pareja as editor: their «Qué vemos juntos». */
const NORMAL_LISTS: Array<{
  id: string;
  name: string;
  description: string;
  items: Array<{ film: Film; addedBy: "normal" | "pareja" }>;
  editor?: Account;
}> = [
  {
    id: "cmaudit0lista0pareja0001",
    name: "Para ver en pareja",
    description: "Lo que vemos juntos los viernes.",
    editor: PAREJA,
    items: [
      { film: F.interstellar, addedBy: "normal" },
      { film: F.laLaLand, addedBy: "pareja" },
      { film: F.chihiro, addedBy: "pareja" },
      { film: F.truman, addedBy: "normal" },
      { film: F.barbie, addedBy: "pareja" },
      { film: F.poorThings, addedBy: "normal" },
      { film: F.stranger, addedBy: "normal" },
      { film: F.budapest, addedBy: "pareja" },
    ],
  },
  {
    id: "cmaudit0lista0mexico0001",
    name: "Cine mexicano",
    description: "Las que siempre recomiendo.",
    items: [
      { film: F.yTuMama, addedBy: "normal" },
      { film: F.fauno, addedBy: "normal" },
      { film: F.roma, addedBy: "normal" },
      { film: F.amoresPerros, addedBy: "normal" },
    ],
  },
];

/**
 * «Tu historial» en Buscar (FIL-IDEA44): fichas and people Normal opened, newest first
 * (`hoursAgo`). One ficha is of a title outside the library (Shōgun is not saved).
 */
const NORMAL_OPENED_FICHAS: Array<{ film: Film; hoursAgo: number }> = [
  { film: F.dune2, hoursAgo: 1 },
  { film: F.shogun, hoursAgo: 3 },
  { film: F.severance, hoursAgo: 20 },
  { film: F.parasite, hoursAgo: 30 },
  { film: F.breakingBad, hoursAgo: 50 },
  { film: F.oppenheimer, hoursAgo: 75 },
];
const NORMAL_OPENED_PEOPLE: Array<{ id: number; name: string; role: "director" | "reparto" | "guion"; roleLabel: string; hoursAgo: number }> = [
  { id: 137427, name: "Denis Villeneuve", role: "director", roleLabel: "Dirección", hoursAgo: 2 },
  { id: 505710, name: "Zendaya", role: "reparto", roleLabel: "Actriz", hoursAgo: 4 },
  { id: 21684, name: "Bong Joon-ho", role: "director", roleLabel: "Dirección", hoursAgo: 31 },
  { id: 45400, name: "Greta Gerwig", role: "director", roleLabel: "Dirección", hoursAgo: 52 },
  { id: 2037, name: "Cillian Murphy", role: "reparto", roleLabel: "Actor", hoursAgo: 76 },
  { id: 13520, name: "Aaron Sorkin", role: "guion", roleLabel: "Guion", hoursAgo: 98 },
];

/** Normal's Favoritas (fixed list). */
const NORMAL_FAVORITAS = [F.parasite, F.breakingBad, F.dune2];
/** Pareja's Favoritas: the list behind the seeded invite link (FIL-84). */
const PAREJA_FAVORITAS = [F.amelie, F.budapest, F.up, F.laLaLand];

/** Normal's pinned saved view in Quiero ver. */
const NORMAL_VIEW = { id: "cmaudit0vista0series0001", name: "Solo series", query: "kind=SERIES" };

/** The app's convention for a diary day: noon UTC of that civil date (`isoDateToUtcNoon`). */
const watchedAt = (day: string) => new Date(`2026-${day}T12:00:00.000Z`);

/**
 * FIL-84 · Fake rows behind the screens whose address holds a token or an id, so a walk (and
 * Plania's Mapa) can open each one as Normal:
 * - /extras/retos/<id>: an open Mayor o menor reto from Pareja to Normal (listed in Duelos, «Te toca»).
 * - /reto/<token>: a link reto from Pareja (the page Normal sees as someone who got the link).
 * - /extras/quinielas/grupo/<id> and /extras/quinielas/unirse/<token>: a group of Normal's for each
 *   ceremony in season, with Pareja as member (listed on the ceremony; the owner sees the link).
 * - /unirse/<token>: a group invite to Pareja's Favoritas (Normal is not a member: the preview).
 * - /unirse-sala/<token> and /ver-juntos/sala/<roomId>: a «Ver juntos» room hosted by Normal; the room
 *   screen shows its link again (the token is kept, as `createRoomInvite` keeps it).
 * - /compartir/*: signed, never stored (`share-token.ts`); the rows already exist, and the paths are
 *   printed when this environment has AUTH_SECRET (the app's must be the same for them to open).
 *
 * The app's tokens are random and shown once; these are derived from a fixed label (`auditToken`)
 * so every run, and every copy of the database, has the same paths, stored as the app stores them
 * (sha256). Retos and the room expire in 2030 instead of 48 hours: a copy made weeks later must
 * still open them.
 */
const AUDIT_EXPIRES = new Date("2030-01-01T12:00:00.000Z");
const AUDIT_IDS = {
  reto: "cmaudit0reto0pareja00001",
  retoLink: "cmaudit0reto0enlace00001",
  invite: "cmaudit0invita0pareja001",
  room: "cmaudit0sala0normal00001",
} as const;
/** Mayor o menor by year: consecutive films never share a year. */
const AUDIT_RETO_FILMS: Film[] = [F.godfather, F.pulpFiction, F.matrix, F.chihiro, F.darkKnight, F.inception, F.budapest, F.parasite, F.dune2];

const seedLinkedScreens = async ({
  catalogFor,
  wrote,
  inviteListId,
}: {
  catalogFor: (film: Film) => Promise<string>;
  wrote: (what: string) => void;
  /** Pareja's Favoritas: a list Normal is not in, so the invite shows its preview. */
  inviteListId: string;
}): Promise<Array<[string, string]>> => {
  const { createHash } = await import("node:crypto");
  const { and, eq } = await import("drizzle-orm");
  const { db, juegoRetos, listInvites, quinielaGroupMembers, quinielaGroups, titles, verJuntosRooms } = await import(
    "../src/db/index"
  );
  const { resolveAuthSecret } = await import("../src/lib/auth/constants");
  const { ceremoniesInSeason, quinielaToday } = await import("../src/lib/quinielas/ceremonies");
  const { groupInvitePath, groupToken, hashGroupToken } = await import("../src/lib/quinielas/groups");
  const { invitePath } = await import("../src/lib/invite-path");
  const { retoLinkPath, retoPath } = await import("../src/lib/juegos/retos/core");
  const { inviteLinkPath } = await import("../src/lib/ver-juntos/invite");
  const { roomScreenPath } = await import("../src/lib/ver-juntos/core");
  const { compatShareId, signShareToken } = await import("../src/lib/share-token");

  /** 43 base64url characters, the shape of the app's random tokens, fixed per label. */
  const auditToken = (label: string) => createHash("sha256").update(`filmia-audit:fil-84:${label}`).digest("base64url");
  const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");
  const paths: Array<[string, string]> = [];

  // Retos: one to Normal, one by link. Both sent by Pareja, who has not played (no partida).
  const sequence = await Promise.all(AUDIT_RETO_FILMS.map((film) => catalogFor(film)));
  const retoLinkToken = auditToken("reto-enlace");
  for (const reto of [
    { id: AUDIT_IDS.reto, toUserId: NORMAL.id, linkTokenHash: null },
    { id: AUDIT_IDS.retoLink, toUserId: null, linkTokenHash: sha256(retoLinkToken) },
  ]) {
    const existing = await db.query.juegoRetos.findFirst({ where: eq(juegoRetos.id, reto.id), columns: { id: true } });
    if (existing) continue;
    const sentAt = new Date("2026-11-20T12:00:00-06:00");
    await db.insert(juegoRetos).values({
      id: reto.id,
      juego: "mayor",
      lens: "year",
      seed: reto.id,
      content: { sequence },
      fromUserId: PAREJA.id,
      toUserId: reto.toUserId,
      linkTokenHash: reto.linkTokenHash,
      status: "abierto",
      createdAt: sentAt,
      sentAt,
      expiresAt: AUDIT_EXPIRES,
    });
    wrote("JuegoReto");
  }
  paths.push(["Reto de Pareja", retoPath(AUDIT_IDS.reto)], ["Reto por enlace", retoLinkPath(retoLinkToken)]);

  // Quinielas: a group of Normal's, with Pareja, for each ceremony in season.
  const secret = resolveAuthSecret();
  for (const ceremony of ceremoniesInSeason(quinielaToday())) {
    const groupId = `cmaudit0quiniela0${ceremony.id.replace(/[^a-z0-9]/gi, "")}`;
    const existing = await db.query.quinielaGroups.findFirst({ where: eq(quinielaGroups.id, groupId), columns: { id: true } });
    // The app derives the link from AUTH_SECRET and heals a stale hash when the owner opens the group.
    const token = secret ? groupToken(groupId, 1, secret) : null;
    if (!existing) {
      await db.insert(quinielaGroups).values({
        id: groupId,
        ceremonyId: ceremony.id,
        ownerId: NORMAL.id,
        name: "Quiniela de auditoría",
        tokenHash: hashGroupToken(token ?? auditToken(`quiniela:${groupId}`)),
        tokenVersion: 1,
        createdAt: new Date("2026-12-08T12:00:00-06:00"),
      });
      wrote("QuinielaGroup");
    }
    for (const userId of [NORMAL.id, PAREJA.id]) {
      const inserted = await db
        .insert(quinielaGroupMembers)
        .values({ groupId, userId, joinedAt: new Date("2026-12-08T12:00:00-06:00") })
        .onConflictDoNothing()
        .returning({ userId: quinielaGroupMembers.userId });
      if (inserted.length > 0) wrote("QuinielaGroupMember");
    }
    paths.push([`Grupo ${ceremony.id}`, `/extras/quinielas/grupo/${groupId}`]);
    if (token) paths.push([`Unirse ${ceremony.id}`, groupInvitePath(token)]);
  }

  // A group link to Pareja's Favoritas (never expires, 25 uses; Favoritas is shared to view only).
  const listToken = auditToken("lista-favoritas-pareja");
  const invite = await db.query.listInvites.findFirst({ where: eq(listInvites.id, AUDIT_IDS.invite), columns: { id: true } });
  if (!invite) {
    await db.insert(listInvites).values({
      id: AUDIT_IDS.invite,
      listId: inviteListId,
      kind: "GROUP",
      role: "VIEWER",
      tokenHash: sha256(listToken),
      createdByUserId: PAREJA.id,
      expiresAt: null,
      maxUses: 25,
      createdAt: new Date("2026-10-01T12:00:00-06:00"),
    });
    wrote("ListInvite");
  }
  paths.push(["Invitación a lista", invitePath(listToken)]);

  // «Ver juntos»: a room hosted by Normal, link not used yet.
  const roomToken = auditToken("sala");
  const room = await db.query.verJuntosRooms.findFirst({
    where: eq(verJuntosRooms.id, AUDIT_IDS.room),
    columns: { id: true, token: true },
  });
  if (!room) {
    await db.insert(verJuntosRooms).values({
      id: AUDIT_IDS.room,
      hostUserId: NORMAL.id,
      tokenHash: sha256(roomToken),
      token: roomToken,
      expiresAt: AUDIT_EXPIRES,
      createdAt: new Date("2026-12-01T12:00:00-06:00"),
    });
    wrote("VerJuntosRoom");
  } else if (room.token === null) {
    // A room seeded before FIL-IDEA46 kept only the hash: give it its token so the room shows the link.
    await db.update(verJuntosRooms).set({ token: roomToken }).where(eq(verJuntosRooms.id, AUDIT_IDS.room));
  }
  // The invite link (welcome for the guest) and the room screen, which the app opens by room id.
  paths.push(["Sala de ver juntos", inviteLinkPath(roomToken)], ["Sala (anfitrión)", roomScreenPath(AUDIT_IDS.room)]);

  // Public share pages: signed with AUTH_SECRET, nothing stored.
  if (secret) {
    const review = await db.query.titles.findFirst({
      where: and(eq(titles.userId, NORMAL.id), eq(titles.catalogId, await catalogFor(F.parasite))),
      columns: { id: true },
    });
    const share = (kind: Parameters<typeof signShareToken>[0], id: string) => `/compartir/${kind}/${signShareToken(kind, id, secret)}`;
    paths.push(
      ["Compartir lista", share("lista", "cmaudit0lista0pareja0001")],
      ["Compartir compat", share("compat", compatShareId("cmaudit0lista0pareja0001", NORMAL.id, PAREJA.id))],
      ["Compartir título", share("titulo", await catalogFor(F.parasite))],
    );
    if (review) paths.push(["Compartir reseña", share("resena", review.id)]);
  }
  return paths;
};

const main = async () => {
  assertLocalDatabase();
  const { installLocalPg, closeLocalPg } = await import("../src/db/local-pg");
  installLocalPg();

  const { and, count, eq, inArray } = await import("drizzle-orm");
  const { createId } = await import("@paralleldrive/cuid2");
  const {
    catalog, cinemaReleases, db, listItems, listMembers, lists, openedFichas, openedPeople, pickEvents, platformCatalogDays,
    platformCrawlRuns, savedViews, titles, users,
  } = await import("../src/db/index");
  const { crawlDay } = await import("../src/lib/recien-llego/crawl");
  const { hashPassword, verifyPassword } = await import("../src/lib/auth/password");
  const { findOrCreateCatalog } = await import("../src/lib/catalog");
  const { DEFAULT_LISTS, FAVORITAS_SLUG, WATCHLIST_SLUG } = await import("../src/lib/lists");
  const { normalizeViewQuery } = await import("../src/lib/watchlist-views");

  const writes = new Map<string, number>();
  const wrote = (what: string) => writes.set(what, (writes.get(what) ?? 0) + 1);

  const catalogIds = new Map<string, string>();
  const catalogFor = async (film: Film) => {
    const key = `${film.kind}:${film.tmdbId}`;
    const known = catalogIds.get(key);
    if (known) return known;
    const { row, created } = await findOrCreateCatalog(film);
    if (created) {
      wrote("Catalog");
      // Only a row this seed just created gets genres: shared rows are never updated.
      if (film.genres?.length) await db.update(catalog).set({ tmdbGenres: film.genres }).where(eq(catalog.id, row.id));
    }
    if (film.tmdbId === F.barbie.tmdbId && film.kind === "MOVIE" && (!row.posterAmbient || !row.overview)) {
      // Only fills the gaps: a colour or synopsis already there is left as it is.
      await db
        .update(catalog)
        .set({ posterAmbient: row.posterAmbient ?? BARBIE_CATALOG.posterAmbient, overview: row.overview ?? BARBIE_CATALOG.overview })
        .where(eq(catalog.id, row.id));
      wrote("Catalog Barbie");
    }
    catalogIds.set(key, row.id);
    return row.id;
  };

  const sameSet = (current: unknown, wanted: string[]) =>
    Array.isArray(current) && current.length === wanted.length && wanted.every((value) => current.includes(value));

  const ensureUser = async (account: Account) => {
    const existing = await db.query.users.findFirst({ where: eq(users.id, account.id) });
    if (!existing) {
      const clash = await db.query.users.findFirst({ where: eq(users.email, account.email), columns: { id: true } });
      if (clash) throw new Error(`${account.email} ya existe con otro id; bórrala a mano en la base local.`);
      await db.insert(users).values({
        id: account.id,
        email: account.email,
        name: account.name,
        passwordHash: await hashPassword(account.password),
        streamingPlatforms: account.platforms,
        onboardedAt: account.onboarded ? new Date("2026-09-01T12:00:00-06:00") : null,
        createdAt: new Date("2026-09-01T12:00:00-06:00"),
      });
      wrote("User");
      return;
    }
    const set: Partial<typeof users.$inferInsert> = {};
    if (existing.email !== account.email) set.email = account.email;
    if (existing.name !== account.name) set.name = account.name;
    if (!existing.passwordHash || !(await verifyPassword(account.password, existing.passwordHash))) {
      set.passwordHash = await hashPassword(account.password);
    }
    if (!sameSet(existing.streamingPlatforms, account.platforms)) set.streamingPlatforms = account.platforms;
    // Nueva's Bienvenida is left as the walk leaves it: a re-run never resets an onboarding in progress.
    if (account.onboarded && !existing.onboardedAt) set.onboardedAt = new Date("2026-09-01T12:00:00-06:00");
    if (Object.keys(set).length > 0) {
      await db.update(users).set(set).where(eq(users.id, account.id));
      wrote("User");
    }
  };

  const ensureDefaultLists = async (userId: string) => {
    const rows = await db.select().from(lists).where(eq(lists.userId, userId));
    for (const list of DEFAULT_LISTS) {
      if (rows.some((row) => row.slug === list.slug)) continue;
      const now = new Date();
      await db.insert(lists).values({
        id: createId(),
        userId,
        slug: list.slug,
        name: list.name,
        description: list.description,
        kind: list.kind,
        createdAt: now,
        updatedAt: now,
      });
      wrote("List");
    }
    const bySlug = async (slug: string) => {
      const row = await db.query.lists.findFirst({ where: and(eq(lists.userId, userId), eq(lists.slug, slug)) });
      if (!row) throw new Error(`No se pudo crear la lista ${slug}.`);
      return row.id;
    };
    return { watchlistId: await bySlug(WATCHLIST_SLUG), favoritasId: await bySlug(FAVORITAS_SLUG) };
  };

  const ensureTitle = async (userId: string, entry: Entry) => {
    const catalogId = await catalogFor(entry.film);
    const wanted = {
      rating: entry.rating ?? null,
      review: entry.review ?? null,
      platform: entry.platform ?? null,
      watchedAt: entry.day ? watchedAt(entry.day) : null,
      seriesStatus: entry.film.kind === "SERIES" ? (entry.seriesStatus ?? null) : null,
      seriesSeason: entry.film.kind === "SERIES" ? (entry.seriesSeason ?? null) : null,
    };
    const existing = await db.query.titles.findFirst({
      where: and(eq(titles.userId, userId), eq(titles.catalogId, catalogId)),
    });
    if (!existing) {
      const createdAt = wanted.watchedAt ?? new Date("2026-09-01T12:00:00-06:00");
      // `Title.updatedAt` has no DB default (Prisma-era column): always set both stamps.
      const fixedId = userId === NORMAL.id && entry.film.tmdbId === F.barbie.tmdbId ? BARBIE_TITLE_ID : createId();
      await db.insert(titles).values({ id: fixedId, userId, catalogId, ...wanted, createdAt, updatedAt: createdAt });
      wrote("Title");
      return catalogId;
    }
    const changed =
      existing.rating !== wanted.rating ||
      existing.review !== wanted.review ||
      existing.platform !== wanted.platform ||
      (existing.watchedAt?.getTime() ?? null) !== (wanted.watchedAt?.getTime() ?? null) ||
      existing.seriesStatus !== wanted.seriesStatus ||
      existing.seriesSeason !== wanted.seriesSeason;
    if (changed) {
      await db.update(titles).set(wanted).where(eq(titles.id, existing.id));
      wrote("Title");
    }
    return catalogId;
  };

  const ensureItem = async (
    listId: string,
    catalogId: string,
    position: number,
    addedByUserId: string,
    queueNote: string | null = null,
  ) => {
    const existing = await db.query.listItems.findFirst({
      where: and(eq(listItems.listId, listId), eq(listItems.catalogId, catalogId)),
    });
    if (!existing) {
      await db.insert(listItems).values({
        listId,
        catalogId,
        position,
        addedByUserId,
        queueNote,
        addedAt: new Date(Date.UTC(2026, 8, 1) + position * 3_600_000),
      });
      wrote("ListItem");
      return;
    }
    if (existing.position !== position || existing.queueNote !== queueNote || existing.addedByUserId !== addedByUserId) {
      await db
        .update(listItems)
        .set({ position, queueNote, addedByUserId })
        .where(and(eq(listItems.listId, listId), eq(listItems.catalogId, catalogId)));
      wrote("ListItem");
    }
  };

  const seedAccount = async (account: Account) => {
    await ensureUser(account);
    if (!account.onboarded) return null;
    const ids = await ensureDefaultLists(account.id);
    for (const entry of account.entries) await ensureTitle(account.id, entry);
    for (const [position, item] of account.queue.entries()) {
      const catalogId = await ensureTitle(account.id, { film: item.film });
      await ensureItem(ids.watchlistId, catalogId, position, account.id, item.note ?? null);
    }
    return ids;
  };

  // 1 · Accounts, titles, Quiero ver.
  const normalLists = await seedAccount(NORMAL);
  const parejaLists = await seedAccount(PAREJA);
  await seedAccount(NUEVA);
  await seedAccount(ADMIN);
  for (const account of LAB) await seedAccount(account);
  if (!normalLists || !parejaLists) throw new Error("Normal o Pareja no tiene listas.");

  // 2 · Normal's Favoritas and own lists; the shared one gets Pareja as editor.
  for (const [position, film] of NORMAL_FAVORITAS.entries()) {
    await ensureItem(normalLists.favoritasId, await catalogFor(film), position, NORMAL.id);
  }
  for (const [position, film] of PAREJA_FAVORITAS.entries()) {
    await ensureItem(parejaLists.favoritasId, await catalogFor(film), position, PAREJA.id);
  }
  for (const list of NORMAL_LISTS) {
    const existing = await db.query.lists.findFirst({ where: eq(lists.id, list.id) });
    if (!existing) {
      const now = new Date("2026-09-05T12:00:00-06:00");
      await db.insert(lists).values({
        id: list.id,
        userId: NORMAL.id,
        name: list.name,
        description: list.description,
        kind: "COLLECTION",
        createdAt: now,
        updatedAt: now,
      });
      wrote("List");
    } else if (existing.userId !== NORMAL.id) {
      throw new Error(`La lista ${list.id} no es de Normal.`);
    } else if (existing.name !== list.name || existing.description !== list.description) {
      await db.update(lists).set({ name: list.name, description: list.description }).where(eq(lists.id, list.id));
      wrote("List");
    }
    for (const [position, item] of list.items.entries()) {
      await ensureItem(list.id, await catalogFor(item.film), position, item.addedBy === "pareja" ? PAREJA.id : NORMAL.id);
    }
    if (list.editor) {
      const member = await db.query.listMembers.findFirst({
        where: and(eq(listMembers.listId, list.id), eq(listMembers.userId, list.editor.id)),
      });
      if (!member) {
        await db.insert(listMembers).values({
          listId: list.id,
          userId: list.editor.id,
          role: "EDITOR",
          joinedAt: new Date("2026-09-06T12:00:00-06:00"),
        });
        wrote("ListMember");
      } else if (member.role !== "EDITOR") {
        await db
          .update(listMembers)
          .set({ role: "EDITOR" })
          .where(and(eq(listMembers.listId, list.id), eq(listMembers.userId, list.editor.id)));
        wrote("ListMember");
      }
    }
  }

  // 3 · Quiero ver · the pinned saved view.
  const viewQuery = normalizeViewQuery(NORMAL_VIEW.query);
  if (viewQuery === "") throw new Error("La vista guardada no tiene filtros.");
  const view = await db.query.savedViews.findFirst({ where: eq(savedViews.id, NORMAL_VIEW.id) });
  if (!view) {
    const now = new Date("2026-10-01T12:00:00-06:00");
    await db.update(savedViews).set({ pinned: false }).where(and(eq(savedViews.userId, NORMAL.id), eq(savedViews.pinned, true)));
    await db.insert(savedViews).values({
      id: NORMAL_VIEW.id, userId: NORMAL.id, name: NORMAL_VIEW.name, query: viewQuery, pinned: true, createdAt: now, updatedAt: now,
    });
    wrote("SavedView");
  } else if (view.userId !== NORMAL.id) {
    throw new Error(`La vista ${NORMAL_VIEW.id} no es de Normal.`);
  }

  // 4 · Cine · two upcoming premieres with «Avísame».
  for (const premiere of PREMIERES) {
    const catalogId = await catalogFor(premiere.film);
    const inserted = await db
      .insert(cinemaReleases)
      .values({ catalogId, mxReleaseDate: premiere.mxReleaseDate, status: "upcoming", popularity: premiere.popularity, source: "tmdb" })
      .onConflictDoNothing()
      .returning({ catalogId: cinemaReleases.catalogId });
    if (inserted.length > 0) wrote("CinemaRelease");
    const reminder = await db.query.pickEvents.findFirst({
      where: and(eq(pickEvents.userId, NORMAL.id), eq(pickEvents.kind, "cine_avisame"), eq(pickEvents.catalogId, catalogId)),
      columns: { id: true },
    });
    if (!reminder) {
      await db.insert(pickEvents).values({
        id: createId(), userId: NORMAL.id, titleId: null, catalogId, kind: "cine_avisame", lens: "cine",
        createdAt: new Date("2026-11-01T12:00:00-06:00"),
      });
      wrote("PickEvent");
    }
  }

  // 4b · Recién llegó (FIL-IDEA36): flatrate offers that appeared in the last 14 days.
  // FIL-IDEA42: each arrival names its origin; the premiere is «estreno», day 3's 30 come from the crawl.
  const arrivalSamples: Array<{ film: Film; platform: keyof typeof SAMPLE_PROVIDER; daysAgo: number; origin: ArrivalOrigin }> = [
    ...RECIEN_LLEGO_SAMPLE.map((sample, index) => ({ ...sample, origin: (index === 0 ? "estreno" : "revision") as ArrivalOrigin })),
    ...RECIEN_LLEGO_BIG_DAY_SAMPLE.map((sample) => ({ ...sample, daysAgo: RECIEN_LLEGO_BIG_DAY, origin: "recorrido" as const })),
  ];
  for (const sample of arrivalSamples) {
    const catalogId = await catalogFor(sample.film);
    const arrivedAt = new Date(Date.now() - sample.daysAgo * 24 * 60 * 60 * 1000);
    arrivedAt.setUTCHours(15, 0, 0, 0);
    await db
      .update(catalog)
      .set({
        availableSince: arrivedAt,
        arrivalOrigin: sample.origin,
        watchProvidersMx: {
          link: null,
          flatrate: [{ ...SAMPLE_PROVIDER[sample.platform], logoPath: null, logoUrl: null }],
          rent: [],
          buy: [],
        },
        watchProvidersFetchedAt: new Date(),
      })
      .where(eq(catalog.id, catalogId));
    wrote("Catalog arrival");
  }

  // 4b · Listas de Filmia (FIL-IDEA45): the two example lists, published, with their titles.
  const { FILMIA_SAMPLE_LISTS } = await import("../src/lib/filmia-lists/sample");
  const { upsertFilmiaList } = await import("../src/lib/filmia-lists/store");
  const { filmiaListItems, filmiaLists } = await import("../src/db/index");
  const filmiaSampleFilms: Record<string, Film[]> = {
    "fil-idea45-dijo": [F.parasite, F.anatomy, F.poorThings, F.everything, F.yTuMama, F.fauno],
    "fil-idea45-seleccion": [F.fightClub, F.silence, F.prestige, F.departed, F.getOut],
  };
  for (const list of FILMIA_SAMPLE_LISTS) {
    const films = filmiaSampleFilms[list.id] ?? [];
    const catalogIds: string[] = [];
    for (const film of films) catalogIds.push(await catalogFor(film));
    const existing = await db.query.filmiaLists.findFirst({ where: eq(filmiaLists.id, list.id) });
    const [items] = await db.select({ n: count() }).from(filmiaListItems).where(eq(filmiaListItems.listId, list.id));
    if (existing?.publishedAt && existing.name === list.name && items.n === catalogIds.length) continue;
    await upsertFilmiaList({ ...list, publishedAt: new Date("2026-12-01T12:00:00-06:00"), catalogIds });
    wrote("FilmiaList");
  }

  // 4d · Screens with a token or id in their address (FIL-84), so the test copy has one of each.
  const linked = await seedLinkedScreens({ catalogFor, wrote, inviteListId: parejaLists.favoritasId });

  // 4c · «Tu historial» en Buscar (FIL-IDEA44): opened fichas and people for Normal only (Nueva stays empty).
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
  for (const opened of NORMAL_OPENED_FICHAS) {
    const { film } = opened;
    const inserted = await db
      .insert(openedFichas)
      .values({
        userId: NORMAL.id, kind: film.kind, tmdbId: film.tmdbId, name: film.name, posterPath: film.posterPath, year: film.year,
        openedAt: hoursAgo(opened.hoursAgo),
      })
      .onConflictDoNothing()
      .returning({ tmdbId: openedFichas.tmdbId });
    if (inserted.length > 0) wrote("OpenedFicha");
  }
  for (const person of NORMAL_OPENED_PEOPLE) {
    const inserted = await db
      .insert(openedPeople)
      .values({
        userId: NORMAL.id, tmdbPersonId: person.id, name: person.name, profilePath: null, role: person.role, roleLabel: person.roleLabel,
        openedAt: hoursAgo(person.hoursAgo),
      })
      .onConflictDoNothing()
      .returning({ tmdbPersonId: openedPeople.tmdbPersonId });
    if (inserted.length > 0) wrote("OpenedPerson");
  }

  // 4c · FIL-IDEA42: today's platform crawl, complete. Each sample title is on its platform today.
  const today = crawlDay();
  const crawlRows: Array<typeof platformCatalogDays.$inferInsert> = [];
  for (const sample of arrivalSamples) {
    crawlRows.push({
      day: today,
      providerId: SAMPLE_PROVIDER[sample.platform].providerId,
      kind: sample.film.kind,
      tmdbId: sample.film.tmdbId,
      catalogId: await catalogFor(sample.film),
    });
  }
  await db.insert(platformCatalogDays).values(crawlRows).onConflictDoNothing();
  const startedAt = new Date(Date.now() - 4 * 60 * 1000);
  const crawlRun = {
    status: "complete" as const,
    cursor: null,
    pagesFetched: Object.keys(SAMPLE_PROVIDER).length * 2,
    titlesSeen: crawlRows.length,
    arrivals: 0,
    catalogAdded: 0,
    error: null,
    startedAt,
    finishedAt: new Date(startedAt.getTime() + 3 * 60 * 1000),
  };
  await db
    .insert(platformCrawlRuns)
    .values({ day: today, ...crawlRun })
    .onConflictDoUpdate({ target: platformCrawlRuns.day, set: crawlRun });
  wrote("PlatformCrawlRun");

  // 5 · Counts and logins.
  const accounts = [NORMAL, PAREJA, NUEVA, ADMIN, ...LAB];
  const ids = accounts.map((account) => account.id);
  const titleCounts = new Map(
    (await db.select({ userId: titles.userId, n: count() }).from(titles).where(inArray(titles.userId, ids)).groupBy(titles.userId)).map(
      (row) => [row.userId, row.n],
    ),
  );
  const listCounts = new Map(
    (await db.select({ userId: lists.userId, n: count() }).from(lists).where(inArray(lists.userId, ids)).groupBy(lists.userId)).map(
      (row) => [row.userId, row.n],
    ),
  );
  const watchedCounts = new Map(
    (
      await db
        .select({ userId: titles.userId, n: count(titles.watchedAt), rated: count(titles.rating), reviews: count(titles.review) })
        .from(titles)
        .where(inArray(titles.userId, ids))
        .groupBy(titles.userId)
    ).map((row) => [row.userId, row]),
  );
  const kinds = new Map(
    (
      await db
        .select({ userId: titles.userId, kind: catalog.kind, n: count() })
        .from(titles)
        .innerJoin(catalog, eq(catalog.id, titles.catalogId))
        .where(inArray(titles.userId, ids))
        .groupBy(titles.userId, catalog.kind)
    ).map((row) => [`${row.userId}:${row.kind}`, row.n]),
  );
  const [shared] = await db.select({ n: count() }).from(listMembers).where(eq(listMembers.userId, PAREJA.id));
  const [reminders] = await db
    .select({ n: count() })
    .from(pickEvents)
    .where(and(eq(pickEvents.userId, NORMAL.id), eq(pickEvents.kind, "cine_avisame")));
  const [views] = await db.select({ n: count() }).from(savedViews).where(eq(savedViews.userId, NORMAL.id));

  console.log(`Base: ${new URL(process.env.DATABASE_URL!).pathname.slice(1)} (local)`);
  console.log(
    writes.size === 0
      ? "Nada que cambiar: 0 escrituras."
      : `Escrituras: ${[...writes.values()].reduce((a, b) => a + b, 0)} (${[...writes].map(([what, n]) => `${what} ${n}`).join(", ")}).`,
  );
  for (const account of accounts) {
    const watched = watchedCounts.get(account.id);
    console.log(
      `${account.name.padEnd(17)} ${account.email.padEnd(24)} títulos ${titleCounts.get(account.id) ?? 0}` +
        ` (pelis ${kinds.get(`${account.id}:MOVIE`) ?? 0}, series ${kinds.get(`${account.id}:SERIES`) ?? 0})` +
        ` · vistos ${watched?.n ?? 0} · calificados ${watched?.rated ?? 0} · reseñas ${watched?.reviews ?? 0}` +
        ` · listas ${listCounts.get(account.id) ?? 0}`,
    );
  }
  console.log(`Listas de Filmia de ejemplo: ${FILMIA_SAMPLE_LISTS.map((list) => list.name).join(" · ")}.`);
  console.log(`Normal: vistas guardadas ${views.n} · avisos de Cine ${reminders.n}. Pareja: miembro de ${shared.n} lista compartida (Qué vemos juntos).`);
  // Emails only: the passwords stay in this file, out of logs and evidence.
  console.log(`Entradas: ${accounts.map((account) => account.email).join(", ")} (contraseñas en scripts/seed-audit.ts).`);
  console.log(`Registro desde cero: usa ${REGISTRO_EMAIL} (no se crea).`);
  console.log("Pantallas con enlace (FIL-84):");
  for (const [label, path] of linked) console.log(`  ${label.padEnd(26)} ${path}`);

  await closeLocalPg();
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
