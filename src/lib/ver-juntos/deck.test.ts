import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAffinityScorer, filmAsTitle } from "@/lib/tonight/affinity";
import type { GroupMember } from "@/lib/tonight/group";
import type { TonightTitle } from "@/lib/tonight/types";
import { composeDeck, type DeckCandidate } from "@/lib/ver-juntos/deck";

const NOW = new Date(2026, 11, 9, 20, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const DRAMA = { id: 18, name: "Drama" };
const COMEDY = { id: 35, name: "Comedia" };
const HORROR = { id: 27, name: "Terror" };

const watchedTitle = (id: string, rating: number, genres: { id: number; name: string }[]): TonightTitle => ({
  id,
  name: id,
  kind: "MOVIE",
  year: 2014,
  runtimeMinutes: 120,
  imdbRating: 7.5,
  imdbVotes: 200_000,
  genres,
  keywords: [],
  people: [],
  originalLanguage: "en",
  platform: null,
  flatrate: [],
  availableOnMine: true,
  watchedAt: new Date(NOW.getTime() - 300 * DAY),
  rating,
  review: null,
  seriesStatus: null,
  seriesSeason: null,
  listSlugs: [],
  availableSince: null,
  createdAt: new Date(NOW.getTime() - 400 * DAY),
});

const library = (prefix: string, likes: typeof DRAMA, dislikes: typeof DRAMA) => [
  ...Array.from({ length: 10 }, (_, i) => watchedTitle(`${prefix}-like${i}`, 9, [likes])),
  ...Array.from({ length: 8 }, (_, i) => watchedTitle(`${prefix}-dislike${i}`, 3, [dislikes])),
];

const member = (id: string, overrides: Partial<GroupMember> = {}): GroupMember => ({
  id,
  name: id,
  scorer: null,
  watched: new Set(),
  platforms: ["NETFLIX"],
  ...overrides,
});

let seq = 0;
const candidate = (catalogId: string, overrides: Partial<DeckCandidate> = {}, genres = [DRAMA]): DeckCandidate => ({
  catalogId,
  title: filmAsTitle({
    id: catalogId,
    name: catalogId,
    kind: "MOVIE",
    year: 2018,
    imdbRating: 7 + (seq++ % 10) / 10,
    imdbVotes: 100_000,
    genres,
    keywords: [],
    people: [],
    originalLanguage: "en",
  }),
  inList: false,
  inBoth: false,
  platforms: ["NETFLIX"],
  popularity: 1000,
  ...overrides,
});

const ids = (deck: { catalogId: string }[]) => deck.map((card) => card.catalogId);

describe("composeDeck · Ver juntos (FIL-I68-3)", () => {
  const host = member("host");
  const guest = member("guest");

  it("puts the titles in both Quiero ver first and then what is new on both platforms", () => {
    const pool = [
      candidate("new-1"),
      candidate("both-1", { inBoth: true }),
      candidate("new-2"),
      candidate("both-2", { inBoth: true }),
    ];
    const deck = composeDeck([host, guest], pool, 24);
    assert.deepEqual(deck.map((card) => card.source), ["ambos", "ambos", "plataformas", "plataformas"]);
    assert.deepEqual(new Set(ids(deck).slice(0, 2)), new Set(["both-1", "both-2"]));
  });

  it("never includes a title either person already watched, even one in both Quiero ver", () => {
    const pool = [
      candidate("seen-by-host", { inBoth: true }),
      candidate("seen-by-guest"),
      candidate("fine", { inBoth: true }),
      candidate("fine-2"),
    ];
    const deck = composeDeck(
      [member("host", { watched: new Set(["seen-by-host"]) }), member("guest", { watched: new Set(["seen-by-guest"]) })],
      pool,
      24,
    );
    assert.deepEqual(new Set(ids(deck)), new Set(["fine", "fine-2"]));
  });

  it("puts what both can stream before what only one can, and drops what nobody can", () => {
    const pool = [
      candidate("both-platforms", { platforms: ["NETFLIX", "MAX"] }),
      candidate("only-host", { platforms: ["NETFLIX"] }),
      candidate("only-guest", { platforms: ["MAX"] }),
      candidate("nowhere", { platforms: [] }),
    ];
    const members = [member("host", { platforms: ["NETFLIX"] }), member("guest", { platforms: ["MAX"] })];
    const deck = composeDeck(members, pool, 24);
    assert.equal(deck[0].catalogId, "both-platforms");
    assert.deepEqual(new Set(ids(deck)), new Set(["both-platforms", "only-host", "only-guest"]));
    assert.deepEqual(ids(composeDeck(members, pool, 1)), ["both-platforms"]);
  });

  it("tops up with titles on one person's platform only when the strict ones do not fill the deck", () => {
    const strict = Array.from({ length: 24 }, (_, i) => candidate(`strict-${String(i).padStart(2, "0")}`));
    const loose = candidate("aaa-only-host", { platforms: ["PRIME"] });
    const members = [member("host", { platforms: ["NETFLIX", "PRIME"] }), member("guest", { platforms: ["NETFLIX"] })];
    assert.deepEqual(new Set(ids(composeDeck(members, [loose, ...strict], 24))), new Set(strict.map((c) => c.catalogId)));
    const short = composeDeck(members, [loose, ...strict.slice(0, 3)], 24);
    assert.equal(short.length, 4);
    assert.equal(ids(short).at(-1), "aaa-only-host");
  });

  it("does not require a platform from someone who has none set", () => {
    const pool = [candidate("a", { platforms: ["NETFLIX"] }), candidate("b", { platforms: ["MAX"] })];
    const deck = composeDeck([member("host", { platforms: ["NETFLIX"] }), member("guest", { platforms: [] })], pool, 24);
    assert.deepEqual(ids(deck), ["a"]);
  });

  it("gives the same cards in the same order whatever order the candidates arrive in", () => {
    const pool = Array.from({ length: 40 }, (_, i) => candidate(`film-${String(i).padStart(2, "0")}`, { inBoth: i % 5 === 0 }));
    const a = composeDeck([host, guest], pool, 24);
    const b = composeDeck([host, guest], [...pool].reverse(), 24);
    assert.equal(a.length, 24);
    assert.deepEqual(ids(a), ids(b));
    assert.equal(new Set(ids(a)).size, 24, "no repeated card");
  });

  it("caps the deck at the size asked and numbers nothing twice", () => {
    const pool = Array.from({ length: 30 }, (_, i) => candidate(`inboth-${i}`, { inBoth: true }));
    assert.equal(composeDeck([host, guest], pool, 24).length, 24);
    assert.equal(composeDeck([host, guest], pool, 20).length, 20);
  });

  it("with two scorers it ranks each group by what both would like, and keeps vetoed titles last", () => {
    const ana = member("ana", { scorer: buildAffinityScorer(library("a", COMEDY, HORROR), [], NOW) });
    const leo = member("leo", { scorer: buildAffinityScorer(library("l", COMEDY, HORROR), [], NOW) });
    const pool = [
      candidate("scary", {}, [HORROR]),
      candidate("funny", {}, [COMEDY]),
      candidate("scary-listed", { inBoth: true }, [HORROR]),
      candidate("funny-listed", { inBoth: true }, [COMEDY]),
    ];
    const deck = composeDeck([ana, leo], pool, 24);
    assert.deepEqual(ids(deck), ["funny-listed", "scary-listed", "funny", "scary"]);
    assert.deepEqual(deck.map((card) => card.source), ["ambos", "ambos", "plataformas", "plataformas"]);
  });

  it("with one scorer (a guest without account) still ranks by that person and fills the deck", () => {
    const ana = member("ana", { scorer: buildAffinityScorer(library("a", COMEDY, HORROR), [], NOW) });
    const pool = [candidate("scary", {}, [HORROR]), candidate("funny", {}, [COMEDY])];
    const deck = composeDeck([ana, member("guest")], pool, 24);
    assert.deepEqual(ids(deck), ["funny", "scary"]);
  });

  it("skips titles listed in `exclude` (the cards of earlier rounds)", () => {
    const pool = [candidate("old"), candidate("fresh")];
    assert.deepEqual(ids(composeDeck([host, guest], pool, 24, new Set(["old"]))), ["fresh"]);
  });

  it("returns fewer than the size when there are not enough titles, never padding", () => {
    assert.equal(composeDeck([host, guest], [candidate("only")], 24).length, 1);
  });
});
