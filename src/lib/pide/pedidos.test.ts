import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mexicoDay } from "@/lib/pide/day";
import { NO_DETAILS, type PideTitle } from "@/lib/pide/engine";
import { addToPedido, deckOrder, foundFirst, isPedidoId, pedidoChipLabel, pedidoSection, pedidoTrail, PEDIDO_TITLES_MAX, readStoredTitle, summaryOf } from "@/lib/pide/pedidos";
import { DEFAULT_PREFS, kindFitsPrefs, kindOfPrefs, parseParaTiPrefs, scopeOfPrefs, togglePref } from "@/lib/pide/prefs";

const title = (tmdbId: number, change: Partial<PideTitle> = {}): PideTitle => ({
  ...NO_DETAILS,
  key: `M${tmdbId}`,
  tmdbId,
  kind: "MOVIE",
  name: `Título ${tmdbId}`,
  year: 2020,
  posterPath: `/p${tmdbId}.jpg`,
  why: "Porque sí",
  where: { tier: "mine", label: "En tu Netflix", platform: "NETFLIX" },
  saved: false,
  rank: 0,
  platforms: ["NETFLIX"],
  ...change,
});

describe("FIL-128 · Para ti's switches", () => {
  it("everything is on until the person says otherwise", () => {
    assert.deepEqual(parseParaTiPrefs({}), DEFAULT_PREFS);
    assert.deepEqual(parseParaTiPrefs(null), DEFAULT_PREFS);
    assert.deepEqual(parseParaTiPrefs({ mine: false, series: false }), { mine: false, movies: true, series: false });
  });

  it("one of «Películas» and «Series» is always on", () => {
    assert.deepEqual(parseParaTiPrefs({ movies: false, series: false }), DEFAULT_PREFS);
    const onlyMovies = togglePref(DEFAULT_PREFS, "series");
    assert.deepEqual(onlyMovies, { mine: true, movies: true, series: false });
    // Turning off the last one hands over to the other, never to nothing.
    assert.deepEqual(togglePref(onlyMovies, "movies"), { mine: true, movies: false, series: true });
    assert.deepEqual(togglePref(DEFAULT_PREFS, "mine"), { mine: false, movies: true, series: true });
  });

  it("decides what Claude is asked and what the deck keeps", () => {
    assert.equal(kindOfPrefs(DEFAULT_PREFS), "all");
    assert.equal(kindOfPrefs({ movies: true, series: false }), "MOVIE");
    assert.equal(kindOfPrefs({ movies: false, series: true }), "SERIES");
    assert.equal(scopeOfPrefs({ mine: true }, true), "mine");
    assert.equal(scopeOfPrefs({ mine: true }, false), "all");
    assert.equal(scopeOfPrefs({ mine: false }, true), "all");
    assert.equal(kindFitsPrefs("SERIES", { movies: true, series: false }), false);
    assert.equal(kindFitsPrefs("MOVIE", { movies: true, series: false }), true);
  });
});

describe("FIL-128 · «Tus pedidos», pure", () => {
  it("only a UUID is a pedido id", () => {
    assert.equal(isPedidoId("3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b"), true);
    assert.equal(isPedidoId("hoy"), false);
    assert.equal(isPedidoId("3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b; drop"), false);
    assert.equal(isPedidoId(undefined), false);
  });

  it("the first answer starts a conversation; a refine goes in front; another batch joins the last step", () => {
    const id = "3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b";
    const first = addToPedido(null, id, "  algo de suspenso ", [title(1), title(2)]);
    assert.deepEqual(first.steps, ["algo de suspenso"]);
    assert.deepEqual(first.titles.map((item) => [item.key, item.step]), [["M1", 0], ["M2", 0]]);

    const refined = addToPedido(first, id, "más oscura", [title(3), title(2), title(4)]);
    assert.deepEqual(refined.steps, ["algo de suspenso", "más oscura"]);
    // The new answer first, in the order it arrived; what was already there stays, once.
    assert.deepEqual(refined.titles.map((item) => [item.key, item.step]), [["M3", 1], ["M4", 1], ["M1", 0], ["M2", 0]]);

    const more = addToPedido(refined, id, null, [title(5)]);
    assert.deepEqual(more.steps, ["algo de suspenso", "más oscura"]);
    assert.deepEqual(more.titles.map((item) => item.key), ["M3", "M4", "M5", "M1", "M2"]);
  });

  it("a conversation never grows past its cap", () => {
    const many = Array.from({ length: PEDIDO_TITLES_MAX + 20 }, (_, index) => title(index + 1));
    assert.equal(addToPedido(null, "x", "todo", many).titles.length, PEDIDO_TITLES_MAX);
  });

  it("deckOrder keeps arrival order inside a step and drops repeats", () => {
    assert.deepEqual(deckOrder([title(1, { step: 0 }), title(2, { step: 1 }), title(1, { step: 1 }), title(3, { step: 1 })]).map((item) => item.key), ["M2", "M3", "M1"]);
  });

  it("summaries count titles and saves, and carry three posters", () => {
    const pedido = addToPedido(null, "x", "comedia", [title(1), title(2, { saved: true }), title(3), title(4)]);
    const summary = summaryOf(pedido, new Date("2026-12-25T10:00:00Z"), new Set(["M3"]));
    assert.deepEqual([summary.count, summary.saved, summary.posters.length, summary.updatedAt], [4, 2, 3, "2026-12-25T10:00:00.000Z"]);
  });

  it("names a conversation for its chip and its row", () => {
    assert.equal(pedidoChipLabel(["algo de suspenso que me tenga al borde"]), "algo de suspenso que…");
    assert.equal(pedidoChipLabel([""]), "Sorpréndeme");
    assert.equal(pedidoTrail(["algo de suspenso", "más oscura"]), "algo de suspenso › más oscura");
  });

  it("sorts conversations into Hoy, Esta semana and Antes by Mexico City days", () => {
    const today = mexicoDay(new Date("2026-12-25T18:00:00Z"));
    assert.equal(pedidoSection("2026-12-25T07:00:00Z", today, mexicoDay), "hoy");
    // 05:30 UTC is still the 24th in Mexico City.
    assert.equal(pedidoSection("2026-12-25T05:30:00Z", today, mexicoDay), "semana");
    assert.equal(pedidoSection("2026-12-20T18:00:00Z", today, mexicoDay), "semana");
    assert.equal(pedidoSection("2026-12-10T18:00:00Z", today, mexicoDay), "antes");
    assert.equal(pedidoSection("nope", today, mexicoDay), "antes");
  });

  it("reads a title stored before FIL-128 without breaking the card", () => {
    const old = { key: "S1396", tmdbId: 1396, kind: "SERIES", name: "Breaking Bad", year: 2008, posterPath: "/bb.jpg", why: "Por Zodiac", where: { tier: "mine", label: "En tu Netflix", platform: "NETFLIX" }, saved: false, rank: 2 };
    const read = readStoredTitle(old);
    assert.deepEqual([read?.kind, read?.platforms, read?.imdbRating, read?.genre, read?.step], ["SERIES", ["NETFLIX"], null, null, 0]);
    assert.equal(readStoredTitle({ key: "X1", name: "nope", where: { tier: "mine", label: "x" } }), null);
    assert.equal(readStoredTitle({ key: "M1", name: "x", where: { tier: "gratis", label: "x" } }), null);
    assert.equal(readStoredTitle("M1"), null);
  });
});

describe("FIL-128 · the title the person was looking for", () => {
  it("leads its answer, whenever its check came back", () => {
    const arrived = [title(1, { rank: 2 }), title(2, { rank: 1, match: true }), title(3, { rank: 3 }), title(4, { rank: 0, match: true })];
    assert.deepEqual(foundFirst(arrived).map((item) => item.key), ["M4", "M2", "M1", "M3"]);
    const pedido = addToPedido(null, "p", "la del maestro que mandan al norte", arrived);
    assert.deepEqual(pedido.titles.map((item) => [item.key, item.match ?? false]), [["M4", true], ["M2", true], ["M1", false], ["M3", false]]);
  });

  it("is read back as found, also when Mexico does not offer it", () => {
    const stored = JSON.parse(JSON.stringify(title(9, { match: true, where: { tier: "none", label: "Hoy no está en ninguna plataforma en México", platform: null }, platforms: [] })));
    const read = readStoredTitle(stored);
    assert.equal(read?.match, true);
    assert.equal(read?.where.tier, "none");
    assert.equal("match" in (readStoredTitle(JSON.parse(JSON.stringify(title(10)))) ?? {}), false);
  });
});
