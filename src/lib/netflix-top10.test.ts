import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectLatestWeek,
  dedupeShows,
  expectedLatestWeekEnd,
  isOfficialListUsable,
  matchCandidates,
  nextOfficialDay,
  normalizeTitle,
  netflixTop10PageUrl,
  officialWeekLabel,
  parseNetflixTitleName,
  parseTop10Header,
  parseTop10ImportRecord,
  parseTop10Line,
  parseTop10VideoIds,
  previousRanksFor,
  streamLines,
  top10ImportIsCurrent,
  videoIdFor,
  weekStartOf,
} from "./netflix-top10";
import { chartHeading, chartSourceLine } from "./service-charts";

const HEADER = "country_name\tcountry_iso2\tweek\tcategory\tweekly_rank\tshow_title\tseason_title\tcumulative_weeks_in_top_10";
const line = (iso: string, week: string, category: string, rank: number, show: string, season = "N/A", weeks = 1) =>
  [iso === "MX" ? "Mexico" : "Argentina", iso, week, category, rank, show, season, weeks].join("\t");

async function* lines(values: string[]) {
  for (const value of values) yield value;
}

describe("Netflix TSV", () => {
  it("keeps only Mexico rows, maps Films / TV and reads seasons and weeks", () => {
    const header = parseTop10Header(HEADER)!;
    assert.equal(parseTop10Line(line("AR", "2026-11-08", "Films", 1, "X"), header), null);
    assert.equal(parseTop10Line(line("MX", "2026-11-08", "Shorts", 1, "X"), header), null);
    assert.deepEqual(parseTop10Line(line("MX", "2026-11-08", "TV", 6, "Lupin", "Lupin: Part 4", 2), header), {
      week: "2026-11-08",
      kind: "SERIES",
      rank: 6,
      showTitle: "Lupin",
      seasonTitle: "Lupin: Part 4",
      weeks: 2,
    });
    assert.equal(parseTop10Line(line("MX", "2026-11-08", "Films", 1, "Sing 2", "N/A", 20), header)?.seasonTitle, null);
  });

  it("refuses a file whose header changed", () => {
    assert.equal(parseTop10Header("country\tweek"), null);
  });

  it("keeps only the latest Mexico week, films before series, by rank", async () => {
    const rows = await collectLatestWeek(
      lines([
        HEADER,
        line("AR", "2026-11-15", "Films", 1, "Other country"),
        line("MX", "2026-11-08", "TV", 2, "B"),
        line("MX", "2026-11-08", "Films", 2, "D"),
        line("MX", "2026-11-01", "Films", 1, "Old"),
        line("MX", "2026-11-08", "Films", 1, "C"),
      ]),
    );
    assert.deepEqual(rows.map((row) => `${row.week}:${row.kind}:${row.rank}:${row.showTitle}`), [
      "2026-11-08:MOVIE:1:C",
      "2026-11-08:MOVIE:2:D",
      "2026-11-08:SERIES:2:B",
    ]);
  });

  it("splits a byte stream into lines across chunk borders", async () => {
    const encoder = new TextEncoder();
    async function* chunks() {
      yield encoder.encode("a\tb\nc");
      yield encoder.encode("d\r\ne");
    }
    const out: string[] = [];
    for await (const value of streamLines(chunks())) out.push(value);
    assert.deepEqual(out, ["a\tb", "cd", "e"]);
  });

  it("keeps one entry per show with its best rank", () => {
    const header = parseTop10Header(HEADER)!;
    const rows = [5, 6, 9].map((rank) => parseTop10Line(line("MX", "2026-11-08", "TV", rank, "Lupin", `Lupin: Part ${rank}`), header)!);
    assert.deepEqual(dedupeShows(rows).map((row) => row.rank), [5]);
  });
});

describe("title matching", () => {
  const hits = [
    { tmdbId: 1, enName: "Thanksgiving Day", originalName: null, popularity: 90 },
    { tmdbId: 2, enName: "Thanksgiving", originalName: "Thanksgiving", popularity: 40 },
    { tmdbId: 3, enName: "Thanksgiving", originalName: null, popularity: 70 },
    { tmdbId: 4, enName: "Odna", originalName: "The One", popularity: 10 },
  ];

  it("takes only exact (normalized) names, most popular first", () => {
    assert.deepEqual(matchCandidates("Thanksgiving", hits).map((hit) => hit.tmdbId), [3, 2]);
    assert.deepEqual(matchCandidates("The One", hits).map((hit) => hit.tmdbId), [4]);
    assert.deepEqual(matchCandidates("Something else", hits), []);
  });

  it("normalizes accents, articles, ampersands and punctuation", () => {
    assert.equal(normalizeTitle("The Fall of El Mayo"), normalizeTitle("Fall of El Mayo"));
    assert.equal(normalizeTitle("Sniper: The Last Stand"), "sniper last stand");
    assert.equal(normalizeTitle("Love & Death"), normalizeTitle("Love and Death"));
    assert.equal(normalizeTitle("Pokémon"), "pokemon");
  });
});

describe("official list fallback and label", () => {
  it("needs six matched titles; below that the list stays «Lo más popular»", () => {
    assert.equal(isOfficialListUsable(5), false);
    assert.equal(isOfficialListUsable(6), true);
    const source = isOfficialListUsable(5) ? "official" : "popularity";
    assert.equal(chartHeading("NETFLIX", source), "Lo más popular en Netflix");
  });

  it("labels the official list with its week", () => {
    assert.equal(weekStartOf("2026-11-08"), "2026-11-02");
    assert.equal(officialWeekLabel("2026-11-02"), "semana del 2 al 8 de noviembre");
    assert.equal(officialWeekLabel("2026-10-27"), "semana del 27 de octubre al 2 de noviembre");
    assert.equal(chartSourceLine("NETFLIX", "official", "2026-11-02"), "Lista oficial de Netflix · semana del 2 al 8 de noviembre");
    assert.equal(chartHeading("NETFLIX", "official"), "Top 10 en México");
  });

  it("knows which week should be out (Tuesday publication)", () => {
    assert.equal(expectedLatestWeekEnd("2026-11-10"), "2026-11-08"); // Tuesday
    assert.equal(expectedLatestWeekEnd("2026-11-09"), "2026-11-01"); // Monday: not out yet
    assert.equal(expectedLatestWeekEnd("2026-11-08"), "2026-11-01"); // Sunday
    assert.equal(expectedLatestWeekEnd("2026-11-14"), "2026-11-08"); // Saturday
  });

  it("names the next Tuesday", () => {
    assert.equal(nextOfficialDay("2026-11-10"), "2026-11-17");
    assert.equal(nextOfficialDay("2026-11-12"), "2026-11-17");
    assert.equal(nextOfficialDay("2026-11-16"), "2026-11-17");
  });
});

describe("Spanish names from Netflix Mexico (FIL-63)", () => {
  // Shapes copied from netflix.com/tudum/top10/mexico and netflix.com/mx/title/<id> (2026-11-29).
  const page = [
    '"top10Video":{"__typename":"Top10PulseVideo","title":"Despicable Me 4","videoId":81776693,"x":1}',
    '"top10Video":{"__typename":"Top10PulseVideo","title":"Dr. Seuss\\\' The Grinch","videoId":80996790,"x":1}',
    '"top10Video":{"__typename":"Top10PulseVideo","title":"The Left Foot Club","videoId":81946744,"x":1}',
    '"top10Video":{"__typename":"Top10PulseVideo","title":"Alicia\\\'s Law: Season 1","videoId":82013595,"x":1}',
    '"top10Video":{"__typename":"Top10PulseVideo","title":"The Left Foot Club","videoId":81946744,"x":1}',
  ].join(",");

  it("reads each title's video id from the Top 10 page, films by name and seasons by season title", () => {
    const ids = parseTop10VideoIds(page);
    assert.equal(ids.size, 4);
    assert.equal(videoIdFor({ showTitle: "Dr. Seuss' The Grinch", seasonTitle: null }, ids), 80996790);
    assert.equal(videoIdFor({ showTitle: "The Left Foot Club", seasonTitle: null }, ids), 81946744);
    assert.equal(videoIdFor({ showTitle: "Alicia's Law", seasonTitle: "Alicia's Law: Season 1" }, ids), 82013595);
    assert.equal(videoIdFor({ showTitle: "Unknown", seasonTitle: null }, ids), null);
    assert.equal(netflixTop10PageUrl("SERIES", "2026-11-22"), "https://www.netflix.com/tudum/top10/mexico/tv?week=2026-11-22");
  });

  it("reads the Spanish name from the title page heading, or from og:title", () => {
    assert.equal(parseNetflixTitleName('<h1 data-uia="x" class="y">El Club del Pie Izquierdo</h1>'), "El Club del Pie Izquierdo");
    assert.equal(parseNetflixTitleName('<h1 class="y">Rock &amp; Roll</h1>'), "Rock & Roll");
    assert.equal(
      parseNetflixTitleName('<meta data-rh="true" property="og:title" content="Ve El Grinch | Netflix"/>'),
      "El Grinch",
    );
    assert.equal(parseNetflixTitleName("<p>nothing</p>"), null);
  });

  it("matches «Dr. Seuss' The Grinch» and «The Left Foot Club» through their Spanish names", () => {
    // TMDB en-US search: no exact name for either.
    const enGrinch = [{ tmdbId: 360920, enName: "The Grinch", originalName: "The Grinch", popularity: 9 }];
    assert.deepEqual(matchCandidates("Dr. Seuss' The Grinch", enGrinch), []);
    // es-MX search with Netflix MX's names: exact.
    const esGrinch = [
      { tmdbId: 360920, enName: "El Grinch", originalName: "The Grinch", popularity: 9 },
      { tmdbId: 8871, enName: "El Grinch: El Duende Que Robó la Navidad", originalName: "How the Grinch Stole Christmas", popularity: 7 },
    ];
    assert.deepEqual(matchCandidates("El Grinch", esGrinch).map((hit) => hit.tmdbId), [360920]);
    const esClub = [{ tmdbId: 1743695, enName: "El Club del Pie Izquierdo", originalName: "El Club del Pie Izquierdo", popularity: 3 }];
    assert.deepEqual(matchCandidates("El Club del Pie Izquierdo", esClub).map((hit) => hit.tmdbId), [1743695]);
  });
});

describe("retrying an incomplete week (FIL-63)", () => {
  const record = (week: string, complete: boolean) => parseTop10ImportRecord({ week, complete, previousRanks: {} });

  it("skips only a current week whose last import matched every row", () => {
    assert.equal(top10ImportIsCurrent("2026-11-16", "2026-11-16", record("2026-11-16", true)), true);
    assert.equal(top10ImportIsCurrent("2026-11-16", "2026-11-16", record("2026-11-16", false)), false);
    // Stored before this record existed (prod on 2026-11-29): try once more.
    assert.equal(top10ImportIsCurrent("2026-11-16", "2026-11-16", null), false);
    // A record for another week says nothing about this one.
    assert.equal(top10ImportIsCurrent("2026-11-16", "2026-11-16", record("2026-11-09", true)), false);
    // A newer week should be out.
    assert.equal(top10ImportIsCurrent("2026-11-09", "2026-11-16", record("2026-11-09", true)), false);
    assert.equal(top10ImportIsCurrent(null, "2026-11-16", null), false);
  });

  it("ignores a malformed record", () => {
    assert.equal(parseTop10ImportRecord(null), null);
    assert.equal(parseTop10ImportRecord({ week: "2026-11-16" }), null);
    assert.deepEqual(parseTop10ImportRecord({ week: "2026-11-16", complete: true }), { week: "2026-11-16", complete: true, previousRanks: {} });
  });

  it("keeps last week's ranks for the chips when the same week is imported again", () => {
    const rows = [
      { catalogId: "a", rank: 1, source: "official", period: "2026-11-09", previousRank: null },
      { catalogId: "b", rank: 4, source: "popularity", period: "2026-11-09", previousRank: null },
    ];
    assert.deepEqual(previousRanksFor(rows, "2026-11-16"), { a: 1 });
    const sameWeek = [
      { catalogId: "a", rank: 2, source: "official", period: "2026-11-16", previousRank: 1 },
      { catalogId: "c", rank: 3, source: "official", period: "2026-11-16", previousRank: null },
    ];
    assert.deepEqual(previousRanksFor(sameWeek, "2026-11-16"), { a: 1 });
    assert.deepEqual(previousRanksFor(sameWeek, "2026-11-16", { a: 5, z: 2 }), { a: 5, z: 2 });
  });
});
