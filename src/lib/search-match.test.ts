import assert from "node:assert/strict";
import { test } from "node:test";
import { clipToMatch, markMatch, originalTitleMatch, pickClearWinner, searchPlatformOf } from "./search-match";

const c = (name: string, originalName: string | null = null) => ({ name, originalName });

test("an entire title that matches alone wins", () => {
  assert.equal(pickClearWinner([c("Parasite"), c("Parasite Dogs"), c("Los parásitos")], "parasite"), 0);
});

test("accents and case do not matter", () => {
  assert.equal(pickClearWinner([c("Amélie"), c("Amelia")], "AMELIE"), 0);
});

test("two titles that match entirely: nobody wins", () => {
  assert.equal(pickClearWinner([c("Dune"), c("Dune", "Dune")], "dune"), null);
});

test("many titles that only start with the query: nobody wins", () => {
  assert.equal(pickClearWinner([c("Amor ciego"), c("Amor sin barreras")], "amor"), null);
});

test("short queries never crown a winner", () => {
  assert.equal(pickClearWinner([c("Up")], "up"), null);
});

test("the original title can win", () => {
  assert.equal(pickClearWinner([c("Parásitos", "Gisaengchung"), c("Otra")], "gisaengchung"), 0);
});

test("marks the matching part of a title", () => {
  assert.deepEqual(markMatch("Parasite", "para"), [
    { text: "Para", match: true },
    { text: "site", match: false },
  ]);
});

test("marks accent-blind, also inside a word", () => {
  assert.deepEqual(markMatch("La Película", "pelic"), [
    { text: "La ", match: false },
    { text: "Pelíc", match: true },
    { text: "ula", match: false },
  ]);
  assert.deepEqual(markMatch("Autobahnpolizei", "poli"), [
    { text: "Autobahn", match: false },
    { text: "poli", match: true },
    { text: "zei", match: false },
  ]);
});

test("original title shows when it differs and holds the match", () => {
  const parts = originalTitleMatch(c("Alarma para cobra 11", "Die Polizei"), "Poli");
  assert.deepEqual(parts, [
    { text: "Die ", match: false },
    { text: "Poli", match: true },
    { text: "zei", match: false },
  ]);
  assert.equal(originalTitleMatch(c("Parasite", "Parasite"), "para"), null);
});

test("«Poli» marks «polizei» in the original title under «Alarma para cobra 11»", () => {
  const parts = originalTitleMatch(c("Alarma para cobra 11", "Alarm für Cobra 11 - Die Autobahnpolizei"), "Poli");
  assert.equal(parts?.find((p) => p.match)?.text, "poli");
  assert.equal(originalTitleMatch(c("Policía", "Policía"), "Poli"), null);
});

test("a long original title is cut to the word that holds the match", () => {
  const parts = markMatch("Alarm für Cobra 11 – Die Autobahnpolizei", "poli");
  assert.deepEqual(clipToMatch(parts), [
    { text: "…Autobahn", match: false },
    { text: "poli", match: true },
    { text: "zei", match: false },
  ]);
  // Short lead, or no match: left as it is.
  assert.deepEqual(clipToMatch(markMatch("Riot Police", "poli")), markMatch("Riot Police", "poli"));
  assert.deepEqual(clipToMatch(markMatch("Antidisturbios y más cosas", "poli")), [
    { text: "Antidisturbios y más cosas", match: false },
  ]);
});

test("platform: one of yours first, else the first one (dim), else none", () => {
  const facts = { minePlatform: null, platform: null, providersPending: false };
  assert.deepEqual(searchPlatformOf({ ...facts, minePlatform: "MUBI", platform: "Netflix" }), {
    platform: "MUBI",
    name: "MUBI",
    mine: true,
  });
  assert.deepEqual(searchPlatformOf({ ...facts, platform: "Netflix" }), {
    platform: "NETFLIX",
    name: "Netflix",
    mine: false,
  });
  // A service Filmia has no logo for still shows its name.
  assert.deepEqual(searchPlatformOf({ ...facts, platform: "Canal Raro" }), {
    platform: null,
    name: "Canal Raro",
    mine: false,
  });
  assert.equal(searchPlatformOf(facts), null);
  assert.equal(searchPlatformOf(null), null);
  // While TMDB is being asked, nothing: it never flips from «another» to «yours».
  assert.equal(searchPlatformOf({ ...facts, platform: "Netflix", providersPending: true }), null);
});
