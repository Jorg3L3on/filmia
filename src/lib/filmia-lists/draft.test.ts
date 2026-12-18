import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseDraftAnswer,
  pendingPublishProblem,
  pickDraftMatch,
  runFilmiaListDraft,
  type DraftDeps,
  type DraftMatch,
  type DraftProposal,
} from "@/lib/filmia-lists/draft";
import type { TmdbHit } from "@/lib/pide/match";

const SOURCE = "Mis favoritas del año: Aftersun, Roma y una tal Ka que no recuerdo bien de qué año era.";

/** The answer Claude would give, simulated: the tests never call Claude. */
const ANSWER = JSON.stringify({
  titles: [
    { title: "Aftersun", original_title: "Aftersun", year: 2022, kind: "pelicula", sure: true },
    { title: "Roma", original_title: "Roma", year: 2018, kind: "pelicula", sure: true },
    { title: "Ka", original_title: "Ka", year: 0, kind: "pelicula", sure: false },
    { title: "Inventada", original_title: "Inventada", year: 2024, kind: "pelicula", sure: true },
    { title: "Roma", original_title: "Roma", year: 2018, kind: "pelicula", sure: true },
  ],
});

const CATALOG: Record<string, DraftMatch> = {
  Aftersun: { catalogId: "M965150", name: "Aftersun", year: 2022, kind: "MOVIE", posterPath: null, exact: true, where: "En MUBI" },
  Roma: { catalogId: "M426426", name: "Roma", year: 2018, kind: "MOVIE", posterPath: null, exact: true, where: "En Netflix" },
  Ka: { catalogId: "M1", name: "Ka", year: 1990, kind: "MOVIE", posterPath: null, exact: false, where: "No disponible en México" },
};

const fakeDeps = (answer: string | null = ANSWER) => {
  const calls = { ask: 0 };
  const deps: DraftDeps = {
    ask: async () => {
      calls.ask++;
      return answer;
    },
    match: async (proposal: DraftProposal) => CATALOG[proposal.title] ?? null,
  };
  return { deps, calls };
};

describe("Listas de Filmia · borrador de Claude", () => {
  it("fills the list with catalog titles and where to see them in Mexico, in the source's order", async () => {
    const { deps } = fakeDeps();
    const outcome = await runFilmiaListDraft(SOURCE, { state: "on" }, deps);
    assert.ok(outcome.ok);
    assert.deepEqual(
      outcome.titles.map((title) => [title.catalogId, title.where, title.pending]),
      [
        ["M965150", "En MUBI", false],
        ["M426426", "En Netflix", false],
        ["M1", "No disponible en México", true],
      ],
    );
    assert.deepEqual(outcome.notFound, ["Inventada (2024)"]);
  });

  it("marks «por confirmar» a title Claude doubts or whose catalog match is not exact", async () => {
    const { deps } = fakeDeps(
      JSON.stringify({
        titles: [
          { title: "Aftersun", original_title: "Aftersun", year: 2022, kind: "pelicula", sure: false },
          { title: "Roma", original_title: "Roma", year: 2018, kind: "pelicula", sure: true },
        ],
      }),
    );
    deps.match = async (proposal) => ({ ...CATALOG[proposal.title]!, exact: proposal.title !== "Roma" });
    const outcome = await runFilmiaListDraft(SOURCE, { state: "on" }, deps);
    assert.ok(outcome.ok);
    assert.deepEqual(outcome.titles.map((title) => title.pending), [true, true]);
  });

  it("never asks Claude when the AI switch is not on", async () => {
    for (const gate of [{ state: "off" }, { state: "no-key" }, { state: "paused", reason: "Anthropic 402" }] as const) {
      const { deps, calls } = fakeDeps();
      const outcome = await runFilmiaListDraft(SOURCE, gate, deps);
      assert.equal(outcome.ok, false);
      assert.ok(!outcome.ok && outcome.reason === "off");
      assert.equal(calls.ask, 0);
    }
  });

  it("asks for the text when it is too short, and says so when Claude's answer is unusable", async () => {
    const short = await runFilmiaListDraft("Roma", { state: "on" }, fakeDeps().deps);
    assert.ok(!short.ok && short.reason === "short");
    const broken = await runFilmiaListDraft(SOURCE, { state: "on" }, fakeDeps("no es json").deps);
    assert.ok(!broken.ok && broken.reason === "failed");
  });

  it("reads Claude's answer: unknown year is null, broken items and repeats are dropped", () => {
    const proposals = parseDraftAnswer(ANSWER);
    assert.equal(proposals?.length, 4);
    assert.equal(proposals?.[2]?.year, null);
    assert.equal(parseDraftAnswer(JSON.stringify({ titles: [{ title: "", kind: "pelicula" }, { title: "X", kind: "corto" }] }))?.length, 0);
    assert.equal(parseDraftAnswer(null), null);
  });

  it("picks the TMDB result the source meant; exact only when name and year agree", () => {
    const hit = (name: string, year: number, popularity = 1): TmdbHit => ({ tmdbId: year, kind: "MOVIE", name, originalName: name, year, posterPath: null, popularity });
    const proposal: DraftProposal = { title: "Roma", originalTitle: "Roma", year: 2018, kind: "MOVIE", sure: true };
    assert.deepEqual(pickDraftMatch([hit("Roma", 2018), hit("Roma", 1972)], proposal), { hit: hit("Roma", 2018), exact: true });
    assert.equal(pickDraftMatch([hit("Roma", 2019)], proposal)?.exact, false);
    const noYear = pickDraftMatch([hit("Ka", 1990, 2), hit("Ka", 2004, 5)], { ...proposal, title: "Ka", originalTitle: "Ka", year: null });
    assert.deepEqual(noYear, { hit: hit("Ka", 2004, 5), exact: false });
    assert.equal(pickDraftMatch([hit("Otra", 2018)], { ...proposal, year: null }), null);
  });

  it("refuses to publish while any title is «por confirmar»", () => {
    assert.equal(pendingPublishProblem(0), null);
    assert.match(pendingPublishProblem(1) ?? "", /el título «por confirmar»/);
    assert.match(pendingPublishProblem(3) ?? "", /los 3 títulos/);
  });
});
