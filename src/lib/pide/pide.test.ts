import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NO_DETAILS, runPide, type PideDeps } from "@/lib/pide/engine";
import { PIDE_SCHEMA } from "@/lib/pide/request";
import { pickTmdbMatch, streamingPlatformsOf, whereToWatch, type TmdbHit } from "@/lib/pide/match";
import { buildPideParams, cleanWhy, completePicks, parsePideAnswer, proposalOf, type PideContext, type PideLibrary } from "@/lib/pide/request";
import type { WatchProvidersMxData } from "@/lib/watch-providers";

const library: PideLibrary = {
  input: {
    titles: [{ name: "Zodiaco", originalName: "Zodiac", year: 2007, kind: "pelicula", genres: ["Crimen (80)"], director: "David Fincher", signal: "stars:10" }],
    lists: [],
    reviews: [],
    platforms: ["Netflix"],
    never: [],
  },
  veins: [{ name: "Obsesión y procedimiento", description: "Investigaciones largas y meticulosas." }],
};

const context = (change: Partial<PideContext> = {}): PideContext => ({
  text: "suspenso que me tenga al borde del asiento",
  kind: "all",
  history: [],
  shown: [],
  unavailable: [],
  recent: [],
  ...change,
});

const offer = (providerId: number, name: string) => ({ providerId, name, logoPath: null, logoUrl: null });
const offers = (change: Partial<WatchProvidersMxData> = {}): WatchProvidersMxData => ({ link: null, flatrate: [], rent: [], buy: [], ...change });

const hit = (tmdbId: number, name: string, year: number, change: Partial<TmdbHit> = {}): TmdbHit => ({
  tmdbId,
  kind: "MOVIE",
  name,
  originalName: name,
  year,
  posterPath: `/p${tmdbId}.jpg`,
  popularity: 10,
  ...change,
});

const answer = (picks: Array<[string, number, string?]>) =>
  JSON.stringify({ picks: picks.map(([title, year, kind = "pelicula"]) => ({ title, original_title: title, year, kind, why: `Por ${title}` })) });

describe("pide · the request", () => {
  it("sends titles, signals and the request, never a person", () => {
    const params = buildPideParams(library, context());
    const sent = JSON.stringify(params);
    assert.match(sent, /Zodiac/);
    assert.match(sent, /stars:10/);
    assert.match(sent, /borde del asiento/);
    assert.doesNotMatch(sent, /@|userId|email|"id"/);
    assert.equal(params.system[1]!.cache_control?.type, "ephemeral");
  });

  it("FIL-68 · asks for a final list with no self-corrections", () => {
    const system = buildPideParams(library, context()).system[0]!.text;
    assert.match(system, /nunca te corrijas/);
    assert.match(system, /sin corchetes/);
  });

  it("an empty request asks for a surprise", () => {
    assert.match(JSON.stringify(buildPideParams(library, context({ text: "  " }))), /sorpréndeme/);
  });
});

describe("pide · reading Claude's answer", () => {
  it("drops broken items and repeats, keeps the order", () => {
    const parsed = parsePideAnswer(
      JSON.stringify({
        picks: [
          { title: "Prisoners", original_title: "Prisoners", year: 2013, kind: "pelicula", why: "Tensa" },
          { title: "", original_title: "x", year: 2013, kind: "pelicula", why: "" },
          { title: "Sin año", original_title: "Sin año", year: "2013", kind: "pelicula", why: "" },
          { title: "Mal tipo", original_title: "Mal tipo", year: 2013, kind: "corto", why: "" },
          { title: "Prisoners", original_title: "Prisoners", year: 2013, kind: "pelicula", why: "Otra vez" },
          { title: "True Detective", original_title: "True Detective", year: 2014, kind: "serie", why: "Larga" },
        ],
      }),
    );
    assert.deepEqual(
      parsed?.map((item) => [item.title, item.kind]),
      [
        ["Prisoners", "MOVIE"],
        ["True Detective", "SERIES"],
      ],
    );
  });

  it("reads the picks already complete while Claude is still writing", () => {
    const partial = '{"picks":[{"title":"A {raro}","original_title":"A","year":2001,"kind":"pelicula","why":"x \\" y"},{"title":"B","original_title":"B","ye';
    assert.deepEqual(
      completePicks(partial).map((item) => (item as { title: string }).title),
      ["A {raro}"],
    );
    assert.deepEqual(completePicks('{"pic'), []);
  });

  it("FIL-68 · a title whose reason takes it back is never shown, streaming or final", () => {
    const pick = (title: string, why: string) => ({ title, original_title: title, year: 2013, kind: "pelicula", why });
    const rejected = [
      "Ojo: esta no; la cambio mentalmente por tensión real abajo.",
      "Esta no, mejor la de abajo.",
      "Corrijo: no es suspenso.",
      "Descártala, ya la vio.",
      "Me equivoqué con esta, la quito.",
    ];
    for (const why of rejected) assert.equal(proposalOf(pick("Mi nombre es Sam", why)), null, why);
    const kept = [
      "Si te atrapó Zodiac, esta no te va a soltar.",
      "Esta no la vas a poder pausar.",
      "Si Parasite lo cambió todo para ti, aquí hay otra sacudida.",
      "Una nota de suspenso que crece cada minuto.",
    ];
    for (const why of kept) assert.equal(proposalOf(pick("La sospecha", why))?.why, why, why);
    const parsed = parsePideAnswer(JSON.stringify({ picks: [pick("A", "Tensa de principio a fin."), pick("B", rejected[0]!), pick("C", "Más tensión real.")] }));
    assert.deepEqual(parsed?.map((item) => item.title), ["A", "C"]);
  });

  it("FIL-67 · a reason reaches the screen without format leftovers", () => {
    assert.equal(cleanWhy("Si Vidas Pasadas te dejó callado, esta noche de plática en Viena es su antecedente perfecto. Ya en Max.]"), "Si Vidas Pasadas te dejó callado, esta noche de plática en Viena es su antecedente perfecto. Ya en Max.");
    assert.equal(cleanWhy('["Tensa hasta el final."}'), "Tensa hasta el final.");
    assert.equal(cleanWhy("Ya en Max.)"), "Ya en Max.");
    assert.equal(cleanWhy("Ya en Max.»"), "Ya en Max.");
    assert.equal(cleanWhy("Del director de «Zodiac»"), "Del director de «Zodiac»");
    assert.equal(cleanWhy("Fincher (otra vez)"), "Fincher (otra vez)");
    assert.equal(cleanWhy(42), "");
    assert.equal(proposalOf({ title: "Antes del amanecer", original_title: "Before Sunrise", year: 1995, kind: "pelicula", why: "Ya en Max.]" })?.why, "Ya en Max.");
  });

  it("not JSON is null", () => {
    assert.equal(parsePideAnswer("lo siento"), null);
    assert.equal(parsePideAnswer(null), null);
  });
});

describe("pide · finding the title Claude meant", () => {
  it("needs the year, prefers the name, then popularity", () => {
    const hits = [hit(1, "Prisoners", 1998, { popularity: 90 }), hit(2, "Prisoners", 2013), hit(3, "Prisoners Island", 2013, { popularity: 99 })];
    assert.equal(pickTmdbMatch(hits, { title: "La sospecha", originalTitle: "Prisoners", year: 2013 })?.tmdbId, 2);
  });

  it("accepts a year off by one (release dates differ by country)", () => {
    assert.equal(pickTmdbMatch([hit(5, "Incendies", 2010)], { title: "Incendies", originalTitle: "Incendies", year: 2011 })?.tmdbId, 5);
  });

  it("never takes a hit from another year", () => {
    assert.equal(pickTmdbMatch([hit(1, "Prisoners", 1998)], { title: "Prisoners", originalTitle: "Prisoners", year: 2013 }), null);
  });

  it("matches across accents and case", () => {
    assert.equal(pickTmdbMatch([hit(7, "Amélie", 2001)], { title: "amelie", originalTitle: "Le Fabuleux Destin d'Amélie Poulain", year: 2001 })?.tmdbId, 7);
  });

  it("two other names of that year is a guess: none", () => {
    assert.equal(pickTmdbMatch([hit(1, "A", 2013), hit(2, "B", 2013)], { title: "C", originalTitle: "C", year: 2013 }), null);
  });
});

describe("pide · where to see it", () => {
  it("your platform first, then another service, then rent, then buy", () => {
    const all = offers({ flatrate: [offer(337, "Disney Plus"), offer(8, "Netflix")], rent: [offer(2, "Apple TV")], buy: [offer(3, "Google Play Movies")] });
    assert.deepEqual(whereToWatch(all, ["NETFLIX"]), { tier: "mine", label: "En tu Netflix", platform: "NETFLIX" });
    assert.equal(whereToWatch(all, [])?.tier, "stream");
    assert.deepEqual(whereToWatch(offers({ rent: [offer(2, "Apple TV")] }), ["NETFLIX"]), { tier: "rent", label: "Renta en Apple TV", platform: null });
    assert.equal(whereToWatch(offers({ buy: [offer(3, "Google Play Movies")] }), [])?.label, "Compra en Google Play Movies");
  });

  it("nothing in Mexico is null", () => {
    assert.equal(whereToWatch(offers(), ["NETFLIX"]), null);
    assert.equal(whereToWatch(null, ["NETFLIX"]), null);
  });

  it("an add-on channel is not your subscription", () => {
    assert.deepEqual(whereToWatch(offers({ flatrate: [offer(1825, "HBO Max Amazon Channel")] }), ["MAX"]), { tier: "channel", label: "Canal extra: HBO Max en Prime Video", platform: null });
    assert.equal(whereToWatch(offers({ flatrate: [offer(2001, "Sony One Apple TV Channel")] }), [])?.label, "Canal extra: Sony One en Apple TV");
  });
});

const fakeDeps = (answers: string[], change: Partial<PideDeps> = {}) => {
  const asked: string[] = [];
  const catalog = new Map<string, TmdbHit>([
    ["Prisoners", hit(146233, "La sospecha", 2013, { originalName: "Prisoners" })],
    ["Zodiac", hit(1949, "Zodiaco", 2007, { originalName: "Zodiac" })],
    ["Sicario", hit(273481, "Sicario", 2015)],
    ["Incendies", hit(46738, "Incendios", 2010, { originalName: "Incendies" })],
    ["Memories of Murder", hit(11423, "Memorias de un asesino", 2003, { originalName: "Memories of Murder" })],
    ["Nowhere", hit(999, "Nowhere", 2015)],
  ]);
  const where: Record<number, WatchProvidersMxData> = {
    146233: offers({ flatrate: [offer(8, "Netflix")] }),
    1949: offers({ flatrate: [offer(8, "Netflix")] }),
    273481: offers({ rent: [offer(2, "Apple TV")] }),
    46738: offers({ flatrate: [offer(11, "MUBI")] }),
    11423: offers({ buy: [offer(3, "Google Play Movies")] }),
    999: offers(),
  };
  const deps: PideDeps = {
    ask: async (params, onItem) => {
      asked.push(params.messages[0]!.content);
      const text = answers.shift() ?? null;
      // Streams like Claude: every complete pick of the answer, in order.
      if (text) completePicks(text).forEach(onItem);
      return text;
    },
    search: async (query) => (catalog.has(query) ? [catalog.get(query)!] : []),
    providers: async (tmdbId) => where[tmdbId] ?? null,
    excluded: new Set(["M1949"]),
    saved: new Set(["M273481"]),
    platforms: ["NETFLIX"],
    ...change,
  };
  return { deps, asked };
};

describe("pide · a whole request", () => {
  it("keeps Claude's order, drops watched and unavailable, marks rentals and saves", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Zodiac", 2007], ["Nowhere", 2015], ["Sicario", 2015], ["Incendies", 2010], ["Inventada", 2020]])]);
    const outcome = await runPide(library, context(), deps);
    assert.deepEqual(
      outcome?.titles.map((title) => [title.key, title.where.tier, title.saved]),
      [
        ["M146233", "mine", false],
        ["M273481", "rent", true],
        ["M46738", "stream", false],
      ],
    );
    assert.equal(outcome?.titles[0]!.name, "La sospecha");
    assert.equal(outcome?.titles[0]!.why, "Por Prisoners");
    assert.deepEqual(outcome?.stats, { proposed: 6, notFound: 1, notInMexico: 1, excluded: 1, calls: 1, found: 0, unfit: 0 });
    assert.equal(asked.length, 1);
  });

  it("hands each title over as soon as it is checked, with its place in Claude's order", async () => {
    const { deps } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])]);
    const seen: Array<[string, number]> = [];
    await runPide(library, context(), deps, (title) => seen.push([title.key, title.rank]));
    assert.deepEqual(
      seen.sort((a, b) => a[1] - b[1]),
      [
        ["M146233", 0],
        ["M273481", 1],
        ["M46738", 2],
      ],
    );
  });

  it("asks once more when fewer than three survive, telling Claude what Mexico lacks", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Nowhere", 2015]]), answer([["Prisoners", 2013], ["Sicario", 2015], ["Memories of Murder", 2003]])]);
    const outcome = await runPide(library, context(), deps);
    assert.equal(asked.length, 2);
    assert.match(asked[1]!, /Nowhere \(2015\)/);
    assert.match(asked[1]!, /La sospecha \(2013\)/);
    assert.deepEqual(outcome?.titles.map((title) => title.key), ["M146233", "M273481", "M11423"]);
  });

  it("a broken first answer is null, so the page can say so", async () => {
    const { deps } = fakeDeps(["no es json"]);
    assert.equal(await runPide(library, context(), deps), null);
  });

  it("respects the kind asked for", async () => {
    const { deps } = fakeDeps([answer([["Prisoners", 2013], ["Incendies", 2010]]), answer([])]);
    const outcome = await runPide(library, context({ kind: "SERIES" }), deps);
    assert.deepEqual(outcome?.titles, []);
  });
});

describe("pide · FIL-128 · what the card draws", () => {
  it("lists every known platform, the person's own first, without add-on channels", () => {
    const data = offers({ flatrate: [offer(11, "MUBI"), offer(8, "Netflix"), offer(1899, "HBO Max Amazon Channel"), offer(8, "Netflix")] });
    assert.deepEqual(streamingPlatformsOf(data, ["NETFLIX"]), ["NETFLIX", "MUBI"]);
    assert.deepEqual(streamingPlatformsOf(data, []), ["MUBI", "NETFLIX"]);
    assert.deepEqual(streamingPlatformsOf(null, ["NETFLIX"]), []);
  });

  it("a title goes out bare and its scores follow: the card never waits for them", async () => {
    const { deps } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])], {
      details: async (title) => (title.key === "M146233" ? { ...NO_DETAILS, genre: "Suspenso · Crimen", runtimeMinutes: 153, imdbRating: 8.2, rtScore: 81, metascore: 70, posterAmbient: "40 60 80" } : null),
    });
    const sent: Array<[string, number | null]> = [];
    const later: string[] = [];
    const outcome = await runPide(
      library,
      context(),
      deps,
      (title) => sent.push([title.key, title.imdbRating]),
      (key, details) => later.push(`${key}:${details.imdbRating}`),
    );
    assert.deepEqual(sent.find(([key]) => key === "M146233"), ["M146233", null]);
    assert.deepEqual(later, ["M146233:8.2"]);
    const first = outcome?.titles[0];
    assert.deepEqual([first?.genre, first?.runtimeMinutes, first?.imdbRating, first?.rtScore, first?.metascore, first?.posterAmbient], ["Suspenso · Crimen", 153, 8.2, 81, 70, "40 60 80"]);
    assert.deepEqual(first?.platforms, ["NETFLIX"]);
    // One without details is still a whole title.
    assert.equal(outcome?.titles[1]?.imdbRating, null);
  });

  it("a details lookup that fails does not lose the title", async () => {
    const { deps } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])], {
      details: async () => {
        throw new Error("omdb down");
      },
    });
    const outcome = await runPide(library, context(), deps);
    assert.equal(outcome?.titles.length, 3);
  });
});

describe("pide · FIL-128 · «Mis plataformas»", () => {
  it("says so to Claude only when it is on", () => {
    const off = buildPideParams(library, context()).messages[0]!.content;
    assert.doesNotMatch(off, /donde|fuera_de_sus_plataformas/);
    const on = buildPideParams(library, context({ scope: "mine", elsewhere: ["Sicario (2015)"] })).messages[0]!.content;
    assert.match(on, /"donde":"solo sus plataformas"/);
    assert.match(on, /Sicario \(2015\)/);
    assert.match(buildPideParams(library, context()).system[0]!.text, /fuera_de_sus_plataformas/);
  });

  it("asks once more when too few are on their platforms, naming what is elsewhere, and keeps those too", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]]), answer([["Memories of Murder", 2003]])]);
    const outcome = await runPide(library, context({ scope: "mine" }), deps);
    assert.equal(asked.length, 2);
    const second = JSON.parse(asked[1]!) as { fuera_de_sus_plataformas: string[]; ya_mostrados: string[] };
    assert.deepEqual(second.fuera_de_sus_plataformas, ["Sicario (2015)", "Incendios (2010)"]);
    assert.deepEqual(second.ya_mostrados, ["La sospecha (2013)", "Sicario (2015)", "Incendios (2010)"]);
    // What is outside their platforms stays in the answer: the deck's closing card offers it.
    assert.deepEqual(outcome?.titles.map((title) => title.where.tier), ["mine", "rent", "stream", "buy"]);
  });

  it("anywhere, three are enough: no second call", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])]);
    await runPide(library, context({ scope: "all" }), deps);
    assert.equal(asked.length, 1);
  });

  it("someone with no platforms is asked as anywhere", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])], { platforms: [] });
    await runPide(library, context({ scope: "mine" }), deps);
    assert.equal(asked.length, 1);
  });
});

/** Claude's answer when the person is looking for one title: the candidates are marked. */
const search = (picks: Array<[string, number, boolean, string?]>) =>
  JSON.stringify({
    picks: picks.map(([title, year, found, kind = "pelicula"]) => ({ title, original_title: title, year, kind, why: `Por ${title}`, es_la_que_busca: found })),
  });

describe("pide · FIL-128 · looking for one title", () => {
  it("Claude is told to find the title a description points at, and says which one it is", () => {
    const system = buildPideParams(library, context()).system[0]!.text;
    assert.match(system, /Busca UN título concreto/);
    assert.match(system, /aunque ya lo haya visto/);
    assert.match(system, /remakes o versiones locales/);
    assert.ok(PIDE_SCHEMA.properties.picks.items.required.includes("es_la_que_busca"));
    assert.equal(proposalOf({ title: "Zodiaco", original_title: "Zodiac", year: 2007, kind: "pelicula", why: "Es la del asesino de las cartas", es_la_que_busca: true })?.match, true);
    // An answer kept from before the rule reads as a plain recommendation.
    assert.equal("match" in (proposalOf({ title: "Zodiaco", original_title: "Zodiac", year: 2007, kind: "pelicula", why: "Por Zodiac" }) ?? {}), false);
  });

  it("the title they were looking for comes even when they already watched it, and one is enough", async () => {
    const { deps, asked } = fakeDeps([search([["Zodiac", 2007, true], ["Prisoners", 2013, false]])]);
    const outcome = await runPide(library, context({ text: "la del asesino que mandaba cartas cifradas a los periódicos", scope: "mine" }), deps);
    assert.deepEqual(
      outcome?.titles.map((title) => [title.key, title.match ?? false, title.where.tier]),
      [
        ["M1949", true, "mine"],
        ["M146233", false, "mine"],
      ],
    );
    // Two titles on their platforms would ask Claude again; the one they wanted is the answer.
    assert.equal(asked.length, 1);
    assert.deepEqual(outcome?.stats, { proposed: 2, notFound: 0, notInMexico: 0, excluded: 0, calls: 1, found: 1, unfit: 0 });
  });

  it("comes even when Mexico does not offer it, and whatever kind the switches ask for", async () => {
    const { deps } = fakeDeps([search([["Nowhere", 2015, true], ["Incendies", 2010, false]])]);
    const outcome = await runPide(library, context({ text: "una película donde nadie llega a ningún lado", kind: "SERIES" }), deps);
    assert.deepEqual(outcome?.titles.map((title) => [title.key, title.match ?? false]), [["M999", true]]);
    assert.deepEqual(outcome?.titles[0]!.where, { tier: "none", label: "Hoy no está en ninguna plataforma en México", platform: null });
    assert.deepEqual(outcome?.titles[0]!.platforms, []);
  });

  it("a candidate that does not exist is not shown: the rest is treated as any other answer", async () => {
    const { deps, asked } = fakeDeps([search([["Inventada", 2020, true], ["Prisoners", 2013, false]]), search([["Sicario", 2015, false], ["Incendies", 2010, false]])]);
    const outcome = await runPide(library, context({ text: "la de un maestro que mandan lejos" }), deps);
    assert.equal(asked.length, 2);
    assert.match(asked[1]!, /Inventada \(2020\)/);
    assert.deepEqual(outcome?.titles.map((title) => title.match ?? false), [false, false, false]);
  });

  it("nobody is looking for a title when nothing was typed: watched ones stay out", async () => {
    const { deps } = fakeDeps([search([["Zodiac", 2007, true], ["Prisoners", 2013, false], ["Sicario", 2015, false], ["Incendies", 2010, false]])]);
    const outcome = await runPide(library, context({ text: "" }), deps);
    assert.deepEqual(outcome?.titles.map((title) => [title.key, title.match ?? false]), [["M146233", false], ["M273481", false], ["M46738", false]]);
  });
});

describe("pide · FIL-157 · what they ask for is what arrives", () => {
  /** Runtime and TMDB genres of the test titles: La sospecha is long, Sicario short, Incendios a drama with some comedy. */
  const facts: Record<string, { runtimeMinutes: number | null; genreIds: number[] }> = {
    M146233: { runtimeMinutes: 153, genreIds: [35] },
    M273481: { runtimeMinutes: 90, genreIds: [35, 28] },
    M46738: { runtimeMinutes: 80, genreIds: [37, 18, 35] },
    M11423: { runtimeMinutes: 85, genreIds: [80, 35] },
    M1949: { runtimeMinutes: 157, genreIds: [80, 18] },
  };
  const measure: PideDeps["facts"] = async (title) => facts[`M${title.tmdbId}`] ?? null;

  it("tells Claude the length and the genre, only when they were said", () => {
    const sent = JSON.parse(buildPideParams(library, context({ text: "una comedia corta para hoy" })).messages[0]!.content) as Record<string, unknown>;
    assert.equal(sent.duracion_maxima_min, 90);
    assert.equal(sent.generos_pedidos, "comedia");
    const plain = JSON.parse(buildPideParams(library, context({ text: "sorpréndeme" })).messages[0]!.content) as Record<string, unknown>;
    assert.deepEqual(Object.keys(plain), ["pide_ahora", "tipo", "pidio_antes", "ya_mostrados", "no_disponibles_en_mexico", "recientes"]);
    assert.match(buildPideParams(library, context()).system[0]!.text, /duracion_maxima_min/);
  });

  it("a long one and one of another genre never reach the page, and Claude is asked again knowing which", async () => {
    const { deps, asked } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]]), answer([["Memories of Murder", 2003]])], { facts: measure });
    const seen: string[] = [];
    const outcome = await runPide(library, context({ text: "una comedia corta para hoy" }), deps, (title) => seen.push(title.key));
    assert.deepEqual(seen, ["M273481", "M11423"]);
    assert.deepEqual(outcome?.titles.map((title) => title.key), seen);
    assert.equal(outcome?.stats.unfit, 2);
    assert.equal(asked.length, 2);
    assert.deepEqual((JSON.parse(asked[1]!) as { no_cumplen: string[] }).no_cumplen.sort(), ["Incendies (2010)", "Prisoners (2013)"]);
  });

  it("the title they are looking for comes however long it is, and so does what is like it", async () => {
    const { deps } = fakeDeps([search([["Zodiac", 2007, true], ["Prisoners", 2013, false]])], { facts: measure });
    const outcome = await runPide(library, context({ text: "una comedia corta donde un asesino manda cartas" }), deps);
    assert.deepEqual(outcome?.titles.map((title) => title.key), ["M1949", "M146233"]);
    assert.equal(outcome?.stats.unfit, 0);
  });

  it("a title whose runtime and genres cannot be read is not lost", async () => {
    const { deps } = fakeDeps([answer([["Prisoners", 2013], ["Sicario", 2015], ["Incendies", 2010]])], {
      facts: async () => {
        throw new Error("tmdb down");
      },
    });
    assert.equal((await runPide(library, context({ text: "una comedia corta" }), deps))?.titles.length, 3);
  });
});
