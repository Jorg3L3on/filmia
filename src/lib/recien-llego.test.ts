import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RECIEN_LLEGO_DAY_COLUMNS,
  RECIEN_LLEGO_HOY_LIMIT,
  RECIEN_LLEGO_PAGE_SIZE,
  RECIEN_LLEGO_WINDOW_DAYS,
  arrivalDayLabel,
  countByPlatform,
  dayOverflows,
  pageDays,
  hoyCartelera,
  filterArrivals,
  isPremiere,
  orderArrivals,
  pageOf,
  groupArrivals,
  pageNotice,
  parseRecienLlegoFilters,
  recienLlegoHref,
  type RecentArrival,
} from "./recien-llego";

const NOW = new Date("2026-12-12T18:00:00Z");

const arrival = (id: string, overrides: Partial<RecentArrival> = {}): RecentArrival => ({
  catalogId: id,
  tmdbId: 1,
  kind: "MOVIE",
  name: id,
  originalName: null,
  year: 2018,
  posterPath: null,
  backdropPath: null,
  platform: "NETFLIX",
  availableSince: "2026-12-10T12:00:00.000Z",
  overview: null,
  imdbRating: null,
  premiere: false,
  ...overrides,
});

describe("recién llegó: limits", () => {
  it("looks back 14 days and pages by 12", () => {
    assert.equal(RECIEN_LLEGO_WINDOW_DAYS, 14);
    assert.equal(RECIEN_LLEGO_PAGE_SIZE, 12);
    assert.equal(RECIEN_LLEGO_HOY_LIMIT, 12);
  });
});

describe("isPremiere", () => {
  it("marks titles from this year or last year in Mexico City", () => {
    assert.equal(isPremiere(2026, NOW), true);
    assert.equal(isPremiere(2025, NOW), true);
    assert.equal(isPremiere(2024, NOW), false);
    assert.equal(isPremiere(null, NOW), false);
  });

  it("uses the Mexico City year on New Year's Eve night", () => {
    // 2027-01-01 03:00 UTC is still 2026-12-31 in Mexico City.
    assert.equal(isPremiere(2025, new Date("2027-01-01T03:00:00Z")), true);
  });
});

describe("orderArrivals", () => {
  it("puts premieres first, then newest arrival first", () => {
    const old = arrival("old-new-day", { availableSince: "2026-12-11T12:00:00.000Z" });
    const premiereOlder = arrival("premiere-older", { premiere: true, availableSince: "2026-12-05T12:00:00.000Z" });
    const premiereNewer = arrival("premiere-newer", { premiere: true, availableSince: "2026-12-09T12:00:00.000Z" });
    const oldOlder = arrival("old-older", { availableSince: "2026-12-02T12:00:00.000Z" });
    const ordered = orderArrivals([oldOlder, old, premiereOlder, premiereNewer]).map((row) => row.catalogId);
    assert.deepEqual(ordered, ["premiere-newer", "premiere-older", "old-new-day", "old-older"]);
  });
});

describe("countByPlatform", () => {
  it("counts each platform in the order the user chose, skipping empty ones", () => {
    const rows = [
      arrival("a", { platform: "MAX" }),
      arrival("b", { platform: "NETFLIX" }),
      arrival("c", { platform: "MAX" }),
    ];
    assert.deepEqual(countByPlatform(rows, ["NETFLIX", "PRIME", "MAX"]), [
      { platform: "NETFLIX", count: 1 },
      { platform: "MAX", count: 2 },
    ]);
  });

  it("keeps the chosen platform with 0, so its filter can be taken off (01-9)", () => {
    const rows = [arrival("a", { platform: "MAX", kind: "MOVIE" }), arrival("b", { platform: "NETFLIX", kind: "SERIES" })];
    assert.deepEqual(hoyCartelera(rows, { platform: "NETFLIX", kind: "MOVIE" }, ["NETFLIX", "PRIME", "MAX"]).platforms, [
      { platform: "NETFLIX", count: 0 },
      { platform: "MAX", count: 1 },
    ]);
  });
});

describe("filterArrivals", () => {
  const rows = [
    arrival("a", { platform: "MAX", kind: "SERIES" }),
    arrival("b", { platform: "NETFLIX", kind: "MOVIE" }),
    arrival("c", { platform: "MAX", kind: "MOVIE" }),
  ];

  it("keeps everything with no filter", () => {
    assert.equal(filterArrivals(rows, {}).length, 3);
  });

  it("narrows by platform and kind together", () => {
    assert.deepEqual(
      filterArrivals(rows, { platform: "MAX", kind: "MOVIE" }).map((row) => row.catalogId),
      ["c"],
    );
  });
});

describe("pageOf", () => {
  const rows = Array.from({ length: 30 }, (_, index) => arrival(`t${index}`));

  it("shows the first pages and says how many are left", () => {
    assert.deepEqual(
      { shown: pageOf(rows, 1).shown.length, remaining: pageOf(rows, 1).remaining },
      { shown: 12, remaining: 18 },
    );
    assert.equal(pageOf(rows, 3).shown.length, 30);
    assert.equal(pageOf(rows, 3).remaining, 0);
  });

  it("treats a bad page number as the first page", () => {
    assert.equal(pageOf(rows, 0).shown.length, 12);
    assert.equal(pageOf(rows, Number.NaN).shown.length, 12);
  });
});

describe("parseRecienLlegoFilters", () => {
  it("reads a known platform, kind and page", () => {
    assert.deepEqual(parseRecienLlegoFilters({ plataforma: "NETFLIX", tipo: "SERIES", pagina: "2" }), {
      platform: "NETFLIX",
      kind: "SERIES",
      page: 2,
      days: [],
    });
  });

  it("keeps the opened days in the address, there and back (01-7)", () => {
    const view = { platform: "MAX" as const, page: 3, days: ["dia-2026-12-09", "dia-2026-12-05"] };
    const href = recienLlegoHref(view);
    assert.equal(href, "/recien-llego?plataforma=MAX&pagina=3&dias=2026-12-09_2026-12-05");
    const params = Object.fromEntries(new URLSearchParams(href.split("?")[1]));
    assert.deepEqual(parseRecienLlegoFilters(params), view);
    assert.equal(recienLlegoHref({ page: 1, days: [] }), "/recien-llego");
    assert.deepEqual(parseRecienLlegoFilters({ dias: "ayer_2026-12-09_<b>" }).days, ["dia-2026-12-09"]);
  });

  it("drops unknown values", () => {
    assert.deepEqual(parseRecienLlegoFilters({ plataforma: "NOPE", tipo: "x", pagina: "-3" }), { page: 1, days: [] });
  });
});

describe("hoyCartelera", () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    catalogId: `c${i}`,
    platform: (i % 3 === 0 ? "NETFLIX" : "MAX") as "NETFLIX" | "MAX",
    kind: (i % 2 === 0 ? "MOVIE" : "SERIES") as "MOVIE" | "SERIES",
  }));

  it("never shows more than 12 and says how many there are", () => {
    const { shown, total } = hoyCartelera(rows, {});
    assert.equal(shown.length, RECIEN_LLEGO_HOY_LIMIT);
    assert.equal(total, 15);
  });

  it("filters by platform and kind before cutting", () => {
    const { shown, total } = hoyCartelera(rows, { platform: "NETFLIX", kind: "MOVIE" });
    assert.deepEqual(
      shown.map((row) => row.catalogId),
      ["c0", "c6", "c12"],
    );
    assert.equal(total, 3);
  });

  it("counts each platform inside the chosen kind", () => {
    const { platforms } = hoyCartelera(rows, { kind: "SERIES" }, ["MAX", "NETFLIX"]);
    assert.deepEqual(platforms, [
      { platform: "MAX", count: 5 },
      { platform: "NETFLIX", count: 2 },
    ]);
  });
});

describe("arrivalDayLabel", () => {
  const now = new Date("2026-12-12T20:00:00Z");
  it("says Hoy and Ayer by the Mexico City day", () => {
    assert.equal(arrivalDayLabel("2026-12-12T15:00:00Z", now), "Hoy");
    assert.equal(arrivalDayLabel("2026-12-12T03:00:00Z", now), "Ayer");
  });
  it("gives the weekday and day for older ones", () => {
    assert.equal(arrivalDayLabel("2026-12-03T18:00:00Z", now), "Jue 3");
  });
});

describe("groupArrivals (FIL-I75-3)", () => {
  it("puts premieres in one group first, then one group per arrival day, newest first", () => {
    const rows = orderArrivals([
      arrival("old-a", { availableSince: "2026-12-10T15:00:00.000Z" }),
      arrival("new-1", { premiere: true, availableSince: "2026-12-05T15:00:00.000Z" }),
      arrival("old-b", { availableSince: "2026-12-12T15:00:00.000Z" }),
      arrival("old-c", { availableSince: "2026-12-10T20:00:00.000Z" }),
      arrival("new-2", { premiere: true, availableSince: "2026-12-11T15:00:00.000Z" }),
    ]);
    const groups = groupArrivals(rows, NOW);
    assert.deepEqual(
      groups.map((group) => [group.label, group.items.map((row) => row.catalogId)]),
      [
        ["Estrenos", ["new-2", "new-1"]],
        ["Hoy", ["old-b"]],
        ["Jue 10", ["old-c", "old-a"]],
      ],
    );
    assert.equal(new Set(groups.map((group) => group.key)).size, groups.length);
  });

  it("has no premiere group when there are none, and nothing for no rows", () => {
    assert.deepEqual(groupArrivals([], NOW), []);
    const groups = groupArrivals([arrival("a", { availableSince: "2026-12-11T15:00:00.000Z" })], NOW);
    assert.deepEqual(groups.map((group) => group.label), ["Ayer"]);
  });
});

describe("pageNotice (FIL-I75-3)", () => {
  const rows = [arrival("a", { platform: "NETFLIX", kind: "MOVIE" })];
  it("asks for platforms before anything else", () => {
    assert.equal(pageNotice([], [], {}), "sin-plataformas");
    assert.equal(pageNotice([], rows, { kind: "SERIES" }), "sin-plataformas");
  });
  it("says nothing arrived when the window is empty", () => {
    assert.equal(pageNotice(["NETFLIX"], [], {}), "vacio");
  });
  it("says the filter left nothing, and shows the list otherwise", () => {
    assert.equal(pageNotice(["NETFLIX", "MAX"], rows, { platform: "MAX" }), "filtro-vacio");
    assert.equal(pageNotice(["NETFLIX"], rows, { kind: "SERIES" }), "filtro-vacio");
    assert.equal(pageNotice(["NETFLIX"], rows, { platform: "NETFLIX", kind: "MOVIE" }), null);
  });
});

describe("pageDays (FIL-I84-4)", () => {
  const bigDay = Array.from({ length: 30 }, (_, index) =>
    arrival(`big-${index}`, { availableSince: `2026-12-09T${String(10 + (index % 10)).padStart(2, "0")}:00:00.000Z` }),
  );
  const rows = orderArrivals([
    arrival("hoy-1", { availableSince: "2026-12-12T15:00:00.000Z" }),
    arrival("hoy-2", { availableSince: "2026-12-12T14:00:00.000Z" }),
    ...bigDay,
    arrival("old-1", { availableSince: "2026-12-05T15:00:00.000Z" }),
  ]);
  const bigKey = "dia-2026-12-09";

  it("knows how many columns of each size two rows of a day overflow", () => {
    assert.deepEqual(RECIEN_LLEGO_DAY_COLUMNS, [3, 4, 6]);
    assert.deepEqual(dayOverflows(6), []);
    assert.deepEqual(dayOverflows(7), [3]);
    assert.deepEqual(dayOverflows(9), [3, 4]);
    assert.deepEqual(dayOverflows(12), [3, 4]);
    assert.deepEqual(dayOverflows(13), [3, 4, 6]);
  });

  it("gives each day its full total even when the page shows only part of it", () => {
    const { days, remaining, visible } = pageDays(rows, 1, NOW, new Set());
    const big = days.find((day) => day.key === bigKey);
    assert.ok(big);
    assert.equal(big.total, 30);
    assert.equal(big.items.length, 12, "a closed day fills its two widest rows, past the page");
    assert.equal(big.open, false);
    assert.deepEqual(big.overflows, [3, 4, 6]);
    assert.equal(days.find((day) => day.label === "Hoy")?.overflows.length, 0);
    assert.equal(visible, 14);
    assert.equal(remaining, 1, "titles behind «Ver los 30» are not paged");
  });

  it("opens a day whole; what follows waits for «Ver más»", () => {
    const { days, remaining, visible } = pageDays(rows, 1, NOW, new Set([bigKey]));
    const big = days.find((day) => day.key === bigKey);
    assert.equal(big?.items.length, 30);
    assert.equal(big?.open, true);
    assert.deepEqual(
      days.map((day) => day.key),
      ["dia-2026-12-12", bigKey],
    );
    assert.equal(visible, 32);
    assert.equal(remaining, 1);
  });

  it("«Ver más» always adds titles, also after opening big days (01-6)", () => {
    const days = orderArrivals(
      Array.from({ length: 5 }, (_, day) =>
        Array.from({ length: 30 }, (_, index) =>
          arrival(`d${day}-${index}`, { availableSince: `2026-12-${String(12 - day).padStart(2, "0")}T15:00:00.000Z` }),
        ),
      ).flat(),
    );
    const open = new Set(["dia-2026-12-12", "dia-2026-12-11"]);
    let before = pageDays(days, 2, NOW, open);
    assert.equal(before.visible, 60);
    for (let page = 3; page <= 5; page += 1) {
      const after = pageDays(days, page, NOW, open);
      assert.ok(after.visible > before.visible, `page ${page} adds titles`);
      before = after;
    }
    assert.equal(before.remaining, 0);
  });

  it("pages small days as before", () => {
    const small = orderArrivals(
      Array.from({ length: 20 }, (_, index) =>
        arrival(`s-${index}`, { availableSince: `2026-12-${String(12 - (index % 10)).padStart(2, "0")}T15:00:00.000Z` }),
      ),
    );
    const first = pageDays(small, 1, NOW, new Set());
    assert.equal(first.visible, 12);
    assert.equal(first.remaining, 8);
    assert.equal(pageDays(small, 2, NOW, new Set()).remaining, 0);
  });

  it("keeps premieres apart, outside the days", () => {
    const { estrenos, days } = pageDays(
      [arrival("p", { premiere: true }), ...rows],
      1,
      NOW,
      new Set(),
    );
    assert.deepEqual(estrenos?.items.map((row) => row.catalogId), ["p"]);
    assert.ok(days.every((day) => day.key !== "estrenos"));
  });
});
