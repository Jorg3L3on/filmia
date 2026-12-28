import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  WATCHLIST_MEMBERSHIP_SLUG,
  titleListMembership,
  titleListMemberships,
} from "./list-membership";

const watchlist = { id: "w", name: "Quiero ver", slug: WATCHLIST_MEMBERSHIP_SLUG };
const favoritas = { id: "f", name: "Favoritas", slug: "favoritas" };
const rewatch = { id: "r", name: "Por rewatch", slug: "por-rewatch" };
const noir = { id: "n", name: "Noir de domingo", slug: null };
const animacion = { id: "a", name: "Animación", slug: null };

describe("titleListMemberships", () => {
  it("returns no lists for an unsaved title", () => {
    assert.deepEqual(titleListMemberships([]), { inWatchlist: false, lists: [] });
  });

  it("keeps Quiero ver out of the saved lists", () => {
    assert.deepEqual(titleListMemberships([watchlist]), { inWatchlist: true, lists: [] });
  });

  it("returns every list, ranked fixed-first then alphabetically", () => {
    const result = titleListMemberships([noir, watchlist, animacion, rewatch, favoritas]);
    assert.equal(result.inWatchlist, true);
    assert.deepEqual(
      result.lists.map((list) => list.id),
      ["f", "r", "a", "n"],
    );
  });

  it("drops duplicate rows for the same list", () => {
    const result = titleListMemberships([favoritas, favoritas, noir]);
    assert.deepEqual(
      result.lists.map((list) => list.id),
      ["f", "n"],
    );
  });

  it("keeps the secondary lists the single-list helper hides", () => {
    const lists = [favoritas, rewatch, noir];
    const single = titleListMembership(lists);
    assert.equal(single.state, "in-list");
    assert.equal(titleListMemberships(lists).lists.length, 3);
  });
});
