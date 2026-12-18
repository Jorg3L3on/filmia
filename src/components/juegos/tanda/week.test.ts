import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { weekBoxes, weekSummary } from "./week";

describe("weekBoxes", () => {
  it("marks played, missed, today and the days still to come, Monday first", () => {
    const boxes = weekBoxes("2026-12-17", ["2026-12-14", "2026-12-16", "2026-12-17"]);
    assert.deepEqual(
      boxes.map((box) => [box.letter, box.state]),
      [
        ["L", "played"],
        ["M", "missed"],
        ["M", "played"],
        ["J", "today"],
        ["V", "later"],
        ["S", "later"],
        ["D", "later"],
      ],
    );
    assert.equal(boxes[3]!.played, true, "today counts as played once answered");
    assert.equal(boxes[0]!.day, "2026-12-14");
  });

  it("leaves today unplayed when nothing was answered, and starts a Sunday's week on Monday", () => {
    const boxes = weekBoxes("2026-12-20", []);
    assert.equal(boxes[0]!.day, "2026-12-14");
    assert.equal(boxes[6]!.state, "today");
    assert.equal(boxes[6]!.played, false);
    assert.ok(boxes.slice(0, 6).every((box) => box.state === "missed"));
  });

  it("reads the week without streaks: only how many days were played", () => {
    assert.equal(weekSummary(weekBoxes("2026-12-17", ["2026-12-14", "2026-12-17"])), "Jugaste 2 días esta semana");
    assert.equal(weekSummary(weekBoxes("2026-12-17", ["2026-12-17"])), "Jugaste 1 día esta semana");
    assert.equal(weekSummary(weekBoxes("2026-12-17", [])), "Esta semana aún no juegas");
  });
});
