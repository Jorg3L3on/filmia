import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { averageStars, castLine, cineCastOf, faceLabel, faceOrDirector, hasHistory, historyLabel, knownFace, type PersonHistory } from "./cine-people";

const person = (id: number, name: string) => ({ id, name, profilePath: null });
const histories = (entries: Record<number, [number, number | null]>) =>
  new Map<number, PersonHistory>(Object.entries(entries).map(([id, [seen, avgRating]]) => [Number(id), { seen, avgRating }]));

describe("hasHistory", () => {
  it("needs three films and four stars", () => {
    assert.equal(hasHistory({ seen: 3, avgRating: 8 }), true);
    assert.equal(hasHistory({ seen: 2, avgRating: 10 }), false);
    assert.equal(hasHistory({ seen: 14, avgRating: 7.9 }), false);
    assert.equal(hasHistory({ seen: 9, avgRating: null }), false);
    assert.equal(hasHistory(undefined), false);
  });
});

describe("knownFace", () => {
  const director = person(1, "Denis Villeneuve");
  const brolin = person(2, "Josh Brolin");
  const zendaya = person(3, "Zendaya");

  it("prefers the director over a better rated actor", () => {
    const face = knownFace([director], [brolin], histories({ 1: [4, 8.2], 2: [9, 9.5] }));
    assert.equal(face?.name, "Denis Villeneuve");
    assert.deepEqual(face?.history, { seen: 4, stars: "4.1★" });
  });

  it("then takes the actor you rate best", () => {
    const face = knownFace([director], [brolin, zendaya], histories({ 1: [2, 10], 2: [9, 8.4], 3: [3, 9] }));
    assert.equal(face?.name, "Zendaya");
    assert.equal(face?.role, "cast");
  });

  it("shows nobody without history, and the director's face where one is always due", () => {
    const known = knownFace([director], [brolin], new Map());
    assert.equal(known, null);
    assert.deepEqual(faceOrDirector(known, [director]), { ...director, role: "director", history: null });
    assert.equal(faceOrDirector(null, []), null);
  });
});

describe("labels", () => {
  it("writes the person and the stars", () => {
    assert.equal(averageStars(8.4), "4.2★");
    assert.equal(averageStars(10), "5★");
    assert.equal(historyLabel({ seen: 14, stars: "4.2★" }), "14 vistas · 4.2★");
    assert.equal(faceLabel({ role: "cast", name: "Sandra Hüller" }), "Con Sandra Hüller");
    assert.equal(faceLabel({ role: "director", name: "Christopher Nolan" }), "De Christopher Nolan");
  });

  it("names the cast in a line", () => {
    assert.equal(castLine([]), null);
    assert.equal(castLine(["Ben Stiller"]), "Con Ben Stiller");
    assert.equal(castLine(["Ben Stiller", "Robert De Niro", "Ariana Grande"]), "Con Ben Stiller y Robert De Niro");
    assert.equal(castLine(["Ben Stiller", "Robert De Niro", "Ariana Grande"], 3), "Con Ben Stiller, Robert De Niro y Ariana Grande");
  });

  it("reads only the cast, and survives anything that is not a list", () => {
    assert.deepEqual(cineCastOf(null), []);
    assert.deepEqual(
      cineCastOf([
        { id: 1, name: "Dir", role: "director" },
        { id: 2, name: "Ana Torrent", role: "cast", profilePath: "/a.jpg" },
        { id: 3, name: "黒澤 明", role: "cast" },
      ]),
      [{ id: 2, name: "Ana Torrent", profilePath: "/a.jpg" }],
    );
  });
});
