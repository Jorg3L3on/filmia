import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasUnreadableNames, isUnreadableName, withReadableNames } from "@/lib/tmdb-readable";

describe("FIL-152 · names in another script take their English one", () => {
  it("only words without a single Latin letter count as unreadable", () => {
    assert.equal(isUnreadableName("ルックバック"), true);
    assert.equal(isUnreadableName("송강호"), true);
    for (const name of ["Amélie", "1917", "", null, undefined, "劇場版 Slam Dunk"]) {
      assert.equal(isUnreadableName(name), false, String(name));
    }
  });

  it("replaces those names by id, in every list, and leaves the rest and the input alone", () => {
    const payload = {
      id: 7,
      name: "송강호",
      cast: [
        { id: 1, title: "Parásitos" },
        { id: 2, title: "앨리" },
        { id: 3, title: "무제" },
      ],
      crew: [{ id: 2, title: "앨리" }],
    };
    const copy = structuredClone(payload);
    assert.equal(hasUnreadableNames(payload), true);
    const english = {
      id: 7,
      name: "Song Kang-ho",
      cast: [
        { id: 3, title: "무제" },
        { id: 2, title: "Ally" },
        { id: 1, title: "Parasite" },
      ],
      crew: [{ id: 2, title: "Ally" }],
    };
    const result = withReadableNames(payload, english);
    assert.equal(result.name, "Song Kang-ho");
    assert.deepEqual(result.cast.map((item) => item.title), ["Parásitos", "Ally", "무제"]);
    assert.equal(result.crew[0]?.title, "Ally");
    assert.deepEqual(payload, copy);
    assert.equal(hasUnreadableNames({ results: [{ id: 1, title: "Parásitos" }] }), false);
  });
});
