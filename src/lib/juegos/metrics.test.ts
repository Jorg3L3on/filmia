import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extrasUsage, extrasUsageWeeks, type ExtrasUsageInput } from "@/lib/juegos/metrics";

const WEEKS = ["2026-11-30", "2026-12-07"];
const JUEGOS = [
  { id: "mayor", name: "Mayor o menor" },
  { id: "linea", name: "Línea de tiempo" },
  { id: "tanda", name: "La tanda" },
  { id: "duelos", name: "Duelos" },
  { id: "quiniela", name: "Quinielas de premios" },
  { id: "estrenos", name: "Quiniela de estrenos" },
  { id: "bingo", name: "Bingo del mes" },
];
const empty: ExtrasUsageInput = { partidas: [], tanda: [], retos: [], votes: [], pronosticos: [] };
const at = (iso: string) => new Date(iso);
const partida = (userId: string, mode: string, answered: number, startedAt: string, finished = true) => ({
  userId,
  juego: "mayor",
  mode,
  answered,
  startedAt: at(startedAt),
  finishedAt: finished ? at(startedAt) : null,
});
const row = (rows: ReturnType<typeof extrasUsage>, id: string) => rows.find((r) => r.id === id)!;

describe("Uso de Extras en /admin (FIL-82)", () => {
  it("weeks run Monday to Sunday in Mexico City time", () => {
    const rows = extrasUsage(
      {
        ...empty,
        partidas: [
          partida("ana", "libre", 3, "2026-12-07T05:59:00Z"), // Sunday 23:59 CDMX: week of 30 Nov
          partida("beto", "libre", 3, "2026-12-07T06:01:00Z"), // Monday 00:01 CDMX: week of 7 Dec
        ],
      },
      WEEKS,
      JUEGOS,
    );
    assert.deepEqual(row(rows, "mayor").cells, [
      { partidas: 1, personas: 1 },
      { partidas: 1, personas: 1 },
    ]);
    assert.deepEqual(extrasUsageWeeks(at("2026-12-14T05:00:00Z"), 2), { current: "2026-12-07", weeks: ["2026-11-30", "2026-12-07"] });
  });

  it("a free partida without answers and an unfinished daily do not count", () => {
    const rows = extrasUsage(
      {
        ...empty,
        partidas: [
          partida("ana", "libre", 0, "2026-12-08T18:00:00Z"),
          partida("ana", "diaria", 2, "2026-12-08T18:00:00Z", false),
          partida("ana", "diaria", 5, "2026-12-09T18:00:00Z"),
          partida("ana", "libre", 1, "2026-12-09T19:00:00Z"),
          partida("beto", "reto", 5, "2026-12-09T19:00:00Z"),
        ],
      },
      WEEKS,
      JUEGOS,
    );
    assert.deepEqual(row(rows, "mayor").cells![1], { partidas: 2, personas: 1 });
    // A diaria with no partidas at all still has a row of zeros, not «sin dato».
    assert.deepEqual(row(rows, "linea").cells, [
      { partidas: 0, personas: 0 },
      { partidas: 0, personas: 0 },
    ]);
  });

  it("counts La tanda, retos, quiniela ballots and pronósticos per week", () => {
    const rows = extrasUsage(
      {
        ...empty,
        tanda: [
          { userId: "ana", kind: "tanda_answered", lens: "2026-12-07|vista", createdAt: at("2026-12-08T18:00:00Z") },
          { userId: "ana", kind: "tanda_answered", lens: "2026-12-07|no", createdAt: at("2026-12-08T18:05:00Z") },
          { userId: "beto", kind: "tanda_dealt", lens: "2026-12-07", createdAt: at("2026-12-08T18:00:00Z") },
        ],
        retos: [
          { fromUserId: "ana", toUserId: "beto", sentAt: at("2026-12-01T18:00:00Z"), finishedAt: at("2026-12-08T18:00:00Z") },
          { fromUserId: "ana", toUserId: null, sentAt: at("2026-12-09T18:00:00Z"), finishedAt: null },
          { fromUserId: "caro", toUserId: "ana", sentAt: null, finishedAt: null },
        ],
        votes: [
          { userId: "ana", ceremonyId: "globos-2027", createdAt: at("2026-12-02T18:00:00Z") },
          { userId: "ana", ceremonyId: "globos-2027", createdAt: at("2026-12-09T18:00:00Z") },
          { userId: "ana", ceremonyId: "oscar-2027", createdAt: at("2026-12-09T18:00:00Z") },
          { userId: "beto", ceremonyId: "oscar-2027", createdAt: at("2026-12-10T18:00:00Z") },
        ],
        pronosticos: [
          { userId: "ana", createdAt: at("2026-12-01T18:00:00Z") },
          { userId: "ana", createdAt: at("2026-12-08T18:00:00Z") },
          { userId: "beto", createdAt: at("2026-12-08T19:00:00Z") },
        ],
      },
      WEEKS,
      JUEGOS,
    );
    assert.deepEqual(row(rows, "tanda").cells, [
      { partidas: 0, personas: 0 },
      { partidas: 1, personas: 1 },
    ]);
    // Sent in the week of 30 Nov; Beto played it the next week, the link reto has no other side.
    assert.deepEqual(row(rows, "duelos").cells, [
      { partidas: 1, personas: 1 },
      { partidas: 1, personas: 2 },
    ]);
    // A ballot counts once, in the week of its first vote.
    assert.deepEqual(row(rows, "quiniela").cells, [
      { partidas: 1, personas: 1 },
      { partidas: 2, personas: 2 },
    ]);
    assert.deepEqual(row(rows, "estrenos").cells, [
      { partidas: 1, personas: 1 },
      { partidas: 2, personas: 2 },
    ]);
  });

  it("the daily tanda still counts people per week, beside the weekly tandas stored before it (FIL-I80)", () => {
    const rows = extrasUsage(
      {
        ...empty,
        tanda: [
          // Ana plays three days of the week of 7 Dec, Sunday included: one person that week.
          { userId: "ana", kind: "tanda_answered", lens: "d:2026-12-07|liked|new", createdAt: at("2026-12-07T18:00:00Z") },
          { userId: "ana", kind: "tanda_answered", lens: "d:2026-12-09|no|old", createdAt: at("2026-12-09T18:00:00Z") },
          { userId: "ana", kind: "tanda_answered", lens: "d:2026-12-13|meh|new", createdAt: at("2026-12-14T03:00:00Z") },
          // Beto's old weekly tanda of 30 Nov, and a daily one on its Sunday.
          { userId: "beto", kind: "tanda_answered", lens: "2026-11-30|liked|new", createdAt: at("2026-12-01T18:00:00Z") },
          { userId: "caro", kind: "tanda_answered", lens: "d:2026-12-06|want|new", createdAt: at("2026-12-07T03:00:00Z") },
          // Dealt but never answered: not a person who played.
          { userId: "dani", kind: "tanda_dealt", lens: "d:2026-12-08|p", createdAt: at("2026-12-08T18:00:00Z") },
          // The next week's Monday is not this week's.
          { userId: "eva", kind: "tanda_answered", lens: "d:2026-12-14|no|old", createdAt: at("2026-12-14T18:00:00Z") },
        ],
      },
      WEEKS,
      JUEGOS,
    );
    assert.deepEqual(row(rows, "tanda").cells, [
      { partidas: 2, personas: 2 },
      { partidas: 1, personas: 1 },
    ]);
  });

  it("games without a record of their own say «sin dato» and go last; the rest by recent partidas", () => {
    const rows = extrasUsage({ ...empty, pronosticos: [{ userId: "ana", createdAt: at("2026-12-08T18:00:00Z") }] }, WEEKS, JUEGOS);
    assert.equal(row(rows, "bingo").cells, null);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["estrenos", "mayor", "linea", "tanda", "duelos", "quiniela", "bingo"],
    );
  });

  it("returns counts only: no user id reaches the result", () => {
    const rows = extrasUsage({ ...empty, partidas: [partida("ana-secret-id", "libre", 2, "2026-12-08T18:00:00Z")] }, WEEKS, JUEGOS);
    assert.equal(JSON.stringify(rows).includes("ana-secret-id"), false);
  });
});
