import "@/lib/test-support/local-db";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { createId } from "@paralleldrive/cuid2";
import { eq, inArray } from "drizzle-orm";
import { catalog, db, juegoPartidas, juegoRetos } from "@/db";
import { loadLiga, ligaSummaryFor } from "@/lib/juegos/liga/store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

/** FIL-I55-3 · the league on the local database, around the Sunday→Monday boundary of 2033-12-26. */
describeWithDb("La liga de la semana (FIL-I55-3)", () => {
  const seed = seeder("t-liga");
  const sunday2359 = new Date("2034-01-02T05:59:00Z");
  const monday0001 = new Date("2034-01-02T06:01:00Z");
  const midweek = new Date("2033-12-28T18:00:00Z");
  /** «Now» on Tuesday of the second week: «semana» = from 2034-01-02, «pasada» = 2033-12-26. */
  const now = new Date("2034-01-03T18:00:00Z");
  const partidaIds: string[] = [];
  const retoIds: string[] = [];
  let ana = "";
  let beto = "";
  let caro = "";
  let dani = "";

  const daily = async (userId: string, score: number, finishedAt: Date, day: string, juego = "mayor") => {
    const id = createId();
    partidaIds.push(id);
    await db.insert(juegoPartidas).values({ id, userId, juego, mode: "diaria", lens: "imdb", day, content: {}, answers: [], score, startedAt: finishedAt, updatedAt: finishedAt, finishedAt });
    return id;
  };
  const retoPartida = async (userId: string, score: number, finishedAt: Date) => {
    const id = createId();
    partidaIds.push(id);
    await db.insert(juegoPartidas).values({ id, userId, juego: "trivia", mode: "reto", lens: "trivia", content: {}, answers: [], score, startedAt: finishedAt, updatedAt: finishedAt, finishedAt });
    return id;
  };
  const reto = async (from: string, to: string | null, fromScore: number, toScore: number, finishedAt: Date) => {
    const id = createId();
    retoIds.push(id);
    await db.insert(juegoRetos).values({
      id,
      juego: "trivia",
      lens: "trivia",
      seed: id,
      content: {},
      fromUserId: from,
      toUserId: to,
      fromPartidaId: await retoPartida(from, fromScore, finishedAt),
      toPartidaId: to ? await retoPartida(to, toScore, finishedAt) : null,
      status: "jugado",
      createdAt: finishedAt,
      sentAt: finishedAt,
      expiresAt: new Date(finishedAt.getTime() + 48 * 3_600_000),
      finishedAt,
    });
  };

  before(async () => {
    ana = await seed.user("Ana Ruiz");
    beto = await seed.user("Beto");
    caro = await seed.user("Carolina");
    dani = await seed.user("Dani"); // never plays
    // Week of 2033-12-26.
    await daily(ana, 8, midweek, "2033-12-28"); // 80
    await daily(ana, 10, sunday2359, "2034-01-01"); // 100, Sunday 23:59
    await reto(ana, beto, 300, 200, midweek); // Ana 60, Beto 20
    await reto(beto, null, 999, 0, midweek); // a link reto: never counts
    // Week of 2034-01-02.
    await daily(beto, 5, monday0001, "2034-01-02"); // 50, Monday 00:01
    await reto(caro, beto, 100, 100, monday0001); // tie: 40 each
  });

  after(async () => {
    if (retoIds.length) await db.delete(juegoRetos).where(inArray(juegoRetos.id, retoIds));
    if (partidaIds.length) await db.delete(juegoPartidas).where(inArray(juegoPartidas.id, partidaIds));
    await seed.cleanup();
  });

  const mine = (rows: Awaited<ReturnType<typeof loadLiga>>["rows"]) =>
    rows.filter((row) => [ana, beto, caro, dani].includes(row.userId)).map((row) => [row.name, row.points]);

  it("points of a fixed week match the rules table", async () => {
    const { week, rows } = await loadLiga(ana, "pasada", now);
    assert.equal(week, "2033-12-26");
    assert.deepEqual(mine(rows), [
      ["Tú", 240],
      ["Beto", 20],
    ]);
  });

  it("Sunday 23:59 and Monday 00:01 (Mexico City) land in different weeks", async () => {
    const last = await loadLiga(beto, "pasada", now);
    const current = await loadLiga(beto, "semana", now);
    assert.equal(current.week, "2034-01-02");
    // Ana's Sunday 23:59 daily is in last week (240 includes its 100); Beto's Monday 00:01 daily is this week's.
    assert.ok(mine(last.rows).some(([name, points]) => name === "Ana" && points === 240));
    assert.deepEqual(mine(current.rows), [
      ["Tú", 90],
      ["Carolina", 40],
    ]);
  });

  it("only the person and who they know: strangers' points never show", async () => {
    // Dani knows nobody: an empty table even though others scored.
    assert.deepEqual((await loadLiga(dani, "historico", now)).rows, []);
    // Ana played a duel with Beto but has nothing with Carolina.
    const names = (await loadLiga(ana, "historico", now)).rows.map((row) => row.name);
    assert.ok(names.includes("Beto"));
    assert.ok(!names.includes("Carolina"), "a stranger is not in Ana's liga");
  });

  it("nobody who did not play, never an email", async () => {
    for (const tab of ["semana", "pasada", "historico"] as const) {
      const { rows } = await loadLiga(dani, tab, now);
      assert.ok(!rows.some((row) => row.userId === dani), `${tab}: Dani did not play`);
      const text = JSON.stringify(rows);
      assert.ok(!text.includes("@"), `${tab}: no email`);
      assert.ok(!text.includes("Ruiz"), `${tab}: first name only`);
    }
    assert.equal(await ligaSummaryFor(dani, now), null);
    const summary = await ligaSummaryFor(caro, now);
    assert.deepEqual(summary && { place: summary.place, points: summary.points, ahead: summary.ahead }, { place: 2, points: 40, ahead: { name: "Beto", gap: 50 } });
  });
});

/** The liga reads only the circle's rows, with the same points: the week from 2034-02-27 crosses two months. */
describeWithDb("La liga lee solo al círculo (FIL-115)", () => {
  const seed = seeder("t-liga-circulo");
  const february = new Date("2034-02-28T18:00:00Z");
  const march = new Date("2034-03-02T18:00:00Z");
  const now = new Date("2034-03-03T18:00:00Z");
  /** A daily without a declared total: scored against the best of the day, whoever made it. */
  const juego = "t-sin-total";
  const partidaIds: string[] = [];
  const retoIds: string[] = [];
  const films: string[] = [];
  let ana = "";
  let beto = "";
  let caro = "";
  let elsa = "";
  let fito = "";

  const partida = async (userId: string, mode: "diaria" | "reto", score: number, finishedAt: Date) => {
    const id = createId();
    partidaIds.push(id);
    await db.insert(juegoPartidas).values({
      id, userId, juego, mode, lens: "t", day: mode === "diaria" ? "2034-02-28" : null, content: {}, answers: [], score, startedAt: finishedAt, updatedAt: finishedAt, finishedAt,
    });
    return id;
  };
  const reto = async (from: string, to: string, fromScore: number, toScore: number) => {
    const id = createId();
    retoIds.push(id);
    await db.insert(juegoRetos).values({
      id, juego: "trivia", lens: "trivia", seed: id, content: {}, fromUserId: from, toUserId: to,
      fromPartidaId: await partida(from, "reto", fromScore, march), toPartidaId: await partida(to, "reto", toScore, march),
      status: "jugado", createdAt: march, sentAt: march, expiresAt: new Date("2034-03-04T18:00:00Z"), finishedAt: march,
    });
  };
  /** Six films in each month of the week, the same ones for everybody. */
  const logFilms = async (userId: string) => {
    for (const [index, catalogId] of films.entries()) await seed.title(userId, catalogId, { watchedAt: index % 2 ? march : february });
  };
  /** Rows the database sent back while `run` was working, and the text they came in. */
  const reading = async <T>(run: () => Promise<T>) => {
    const original = neonConfig.fetchFunction;
    let rows = 0;
    let text = "";
    neonConfig.fetchFunction = async (...args: Parameters<typeof fetch>) => {
      const response: Response = await original(...args);
      const body = await response.clone().text();
      rows += (JSON.parse(body) as { rows?: unknown[] }).rows?.length ?? 0;
      text += body;
      return response;
    };
    try {
      return { result: await run(), rows, text };
    } finally {
      neonConfig.fetchFunction = original;
    }
  };
  const points = (view: Awaited<ReturnType<typeof loadLiga>>) => view.rows.map((row) => [row.name, row.points, row.partidas, row.duelos, row.bingoLineas]);

  before(async () => {
    ana = await seed.user("Ana");
    beto = await seed.user("Beto");
    caro = await seed.user("Carolina"); // knows Ana, logs no film
    elsa = await seed.user("Elsa");
    fito = await seed.user("Fito");
    await seed.collection(ana, "Juntos", [{ userId: beto, role: "VIEWER" }, { userId: caro, role: "VIEWER" }]);
    for (let index = 0; index < 12; index += 1) {
      const film = await seed.film({ name: `Película ${index}`, year: 1975 + (index >> 1) * 5, runtime: index % 4 < 2 ? 160 : 80, genres: ["Animación", "Terror", "Comedia", "Documental", "Ciencia ficción", "Romance", "Crimen", "Western"] });
      await db.update(catalog).set({ originalLanguage: ["ja", "es", "fr"][(index >> 1) % 3], awards: "Won 2 Oscars. 5 wins total." }).where(eq(catalog.id, film.catalogId));
      films.push(film.catalogId);
    }
    await logFilms(ana);
    await partida(ana, "diaria", 50, february);
    await partida(caro, "diaria", 100, february);
    await reto(beto, elsa, 3, 1); // Elsa plays Beto, but Ana does not know her
  });

  after(async () => {
    if (retoIds.length) await db.delete(juegoRetos).where(inArray(juegoRetos.id, retoIds));
    if (partidaIds.length) await db.delete(juegoPartidas).where(inArray(juegoPartidas.id, partidaIds));
    await seed.cleanup();
  });

  it("strangers' films, dailies and duels are not read, and only a day's best reaches the points", async () => {
    const quiet = await reading(() => loadLiga(ana, "semana", now));
    const quietEver = await reading(() => loadLiga(ana, "historico", now));
    const lines = quiet.result.rows.find((row) => row.me)!.bingoLineas;
    assert.ok(lines > 0, "Ana completed bingo lines this week");
    assert.equal(quietEver.result.rows.find((row) => row.me)!.bingoLineas, lines, "both months of the week count");
    assert.deepEqual(points(quiet.result), [
      ["Tú", 50 + 80 * lines, 1, 0, lines],
      ["Carolina", 100, 1, 0, 0],
      ["Beto", 60, 0, 1, 0],
    ]);

    // Two strangers get busy; Fito's 200 is now the best of the day, so everybody's daily is worth half.
    await logFilms(elsa);
    await logFilms(fito);
    await partida(elsa, "diaria", 10, february);
    await partida(fito, "diaria", 200, february);
    await reto(elsa, fito, 5, 5);

    const busy = await reading(() => loadLiga(ana, "semana", now));
    const busyEver = await reading(() => loadLiga(ana, "historico", now));
    assert.equal(busy.rows, quiet.rows, "semana: not one more row");
    assert.equal(busyEver.rows, quietEver.rows, "histórico: not one more row");
    assert.ok(!busy.text.includes(fito) && !busyEver.text.includes(fito), "a stranger never leaves the database");
    assert.deepEqual(points(busy.result), [
      ["Tú", 25 + 80 * lines, 1, 0, lines],
      ["Beto", 60, 0, 1, 0],
      ["Carolina", 50, 1, 0, 0],
    ]);
  });
});
