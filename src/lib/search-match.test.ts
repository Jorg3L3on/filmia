import assert from "node:assert/strict";
import { test } from "node:test";
import { markMatch, originalTitleMatch, pickClearWinner } from "./search-match";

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

test("platform: one of yours first, else the first one as an outline, else none", async () => {
  const { chooseSearchPlatform } = await import("./search-match");
  const flat = [
    { providerId: 8, name: "Netflix" },
    { providerId: 11, name: "MUBI" },
  ];
  assert.deepEqual(chooseSearchPlatform(flat, ["MUBI"]), { platform: "MUBI", mine: true });
  assert.deepEqual(chooseSearchPlatform(flat, []), { platform: "NETFLIX", mine: false });
  assert.deepEqual(chooseSearchPlatform(flat, ["DISNEY"]), { platform: "NETFLIX", mine: false });
  assert.equal(chooseSearchPlatform([], ["MUBI"]), null);
  assert.equal(chooseSearchPlatform(null, []), null);
});
