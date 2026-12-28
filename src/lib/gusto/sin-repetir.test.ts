import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addCorrection, removeCorrection } from "@/lib/gusto/corrections";
import { withoutRepeats, type GustoLine, type GustoView } from "@/lib/gusto/rules-portrait";
import { withPersonNames, type UniversoFilm } from "@/lib/universo/core";

const line = (key: string, name: string): GustoLine => ({ key, name, evidence: "" });
const view = (tuyo: GustoLine[], explorar: GustoLine[]): GustoView => ({ size: 30, source: "rules", tuyo, nunca: [], explorar });

describe("Tu gusto y Tu universo (FIL-147)", () => {
  it("«Quieres explorar» leaves out what «Lo tuyo» already names", () => {
    const seen = withoutRepeats(view([line("mood:cry", "Para llorar: drama y romance")], [line("explore:genre:18", "Drama"), line("explore:genre:35", "Comedia")]));
    assert.deepEqual(seen.explorar.map((item) => item.name), ["Comedia"]);
  });

  it("a word inside another one is not a repeat", () => {
    const seen = withoutRepeats(view([line("mood:cry", "Para llorar: melodrama")], [line("explore:genre:18", "Drama")]));
    assert.equal(seen.explorar.length, 1);
  });

  it("undoing «No es cierto» removes only that correction", () => {
    const now = new Date();
    const both = addCorrection(addCorrection([], "tuyo", "mood:cry", now), "explorar", "mood:cry", now);
    assert.deepEqual(removeCorrection(both, "tuyo", "mood:cry").map((item) => item.section), ["explorar"]);
  });

  it("a person is shown with their Latin name when there is one", () => {
    const film = { catalogId: "a", tmdbId: 1, name: "Parásitos", year: 2019, posterPath: null, watchedAt: new Date(), people: [{ id: 7, name: "송강호", role: "cast" }, { id: 8, name: "정재일", role: "composer" }] } as unknown as UniversoFilm;
    assert.deepEqual(withPersonNames([film], new Map([[7, "Song Kang-ho"]]))[0]!.people.map((person) => person.name), ["Song Kang-ho", "정재일"]);
  });
});
