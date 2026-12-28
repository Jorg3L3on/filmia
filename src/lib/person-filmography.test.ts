import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPersonSearchHref,
  countRoles,
  departmentLabel,
  directorCandidates,
  hasDirectedWork,
  isPersonTipo,
  menuRoles,
  parseFilmography,
  isRealDirectorFor,
  personNameMatchesQuery,
  personRoleLine,
  personYearsLabel,
  resolvePersonQuery,
  roleForDepartment,
  roleWithWork,
  summarizeFilmography,
  toPersonHits,
  type TmdbCombinedCredits,
} from "./person-filmography";

const movie = (id: number, title: string, date: string, extra: object = {}) => ({
  id,
  media_type: "movie",
  title,
  original_title: title,
  release_date: date,
  poster_path: `/${id}.jpg`,
  ...extra,
});

const tv = (id: number, name: string, date: string, extra: object = {}) => ({
  id,
  media_type: "tv",
  name,
  original_name: name,
  first_air_date: date,
  poster_path: null,
  ...extra,
});

const credits: TmdbCombinedCredits = {
  cast: [
    movie(1, "Midsommar", "2019-07-03", { character: "Dani" }),
    tv(2, "Hot Ones", "2015-03-12", { character: "Self", episode_count: 1 }),
    tv(3, "Jimmy Kimmel Live!", "2003-01-26", { character: "Self - Guest", episode_count: 4 }),
    tv(4, "Hawkeye", "2021-11-24", { character: "Yelena Belova", episode_count: 3 }),
    tv(5, "Cameo Show", "2020-01-01", { character: "Barista", episode_count: 1 }),
    movie(6, "Oppenheimer", "2023-07-19", { character: "" }),
    movie(6, "Oppenheimer", "2023-07-19", { character: "Jean Tatlock" }),
    movie(7, "Untitled", "", { character: "Lead" }),
    movie(8, "Adult thing", "2010-01-01", { character: "X", adult: true }),
  ],
  crew: [
    movie(10, "Se7en", "1995-09-22", { job: "Director" }),
    movie(11, "Fight Club", "1999-10-15", { job: "Director" }),
    movie(11, "Fight Club", "1999-10-15", { job: "Executive Producer" }),
    movie(12, "Mank", "2020-11-13", { job: "Director" }),
    movie(13, "Zodiac", "2007-03-02", { job: "Thanks" }),
    tv(14, "MINDHUNTER", "2017-10-13", { job: "Director", episode_count: 7 }),
    tv(14, "MINDHUNTER", "2017-10-13", { job: "Executive Producer", episode_count: 19 }),
    tv(15, "The Hire", "2001-04-26", { job: "Creator" }),
    movie(16, "Blade Runner 2049", "2017-10-04", { job: "Director of Photography" }),
    movie(17, "Fargo", "1996-03-08", { job: "Director of Photography" }),
    movie(18, "Fargo", "1996-03-08", { job: "Creator" }),
  ],
};

describe("parseFilmography", () => {
  it("director: film Director credits plus series directed or created, newest first, deduped", () => {
    const entries = parseFilmography(credits, "director");
    assert.deepEqual(
      entries.map((entry) => `${entry.kind}:${entry.name}`),
      [
        "MOVIE:Mank",
        "SERIES:MINDHUNTER",
        "SERIES:The Hire",
        "MOVIE:Fight Club",
        "MOVIE:Se7en",
      ],
    );
    assert.equal(entries[0]?.year, 2020);
    assert.equal(entries[0]?.posterPath, "/12.jpg");
  });

  it("reparto: keeps characters, drops «Self» appearances, one-episode cameos and adult titles", () => {
    const entries = parseFilmography(credits, "reparto");
    assert.deepEqual(
      entries.map((entry) => [entry.name, entry.character]),
      [
        ["Oppenheimer", "Jean Tatlock"],
        ["Hawkeye", "Yelena Belova"],
        ["Midsommar", "Dani"],
        ["Untitled", "Lead"],
      ],
    );
    assert.equal(entries.at(-1)?.date, null, "undated credits go last");
  });

  it("fotografia: only Director of Photography", () => {
    const entries = parseFilmography(credits, "fotografia");
    assert.deepEqual(
      entries.map((entry) => entry.name),
      ["Blade Runner 2049", "Fargo"],
    );
  });

  it("tolerates missing payloads", () => {
    assert.deepEqual(parseFilmography(null, "director"), []);
    assert.deepEqual(parseFilmography({}, "reparto"), []);
  });
});

describe("filmography cleanup (FIL-I16-3, real TMDB credits)", () => {
  // Brad Pitt (287) and David Fincher (7467), as combined_credits sent them on 2026-10-17.
  const pitt: TmdbCombinedCredits = {
    cast: [
      movie(466420, "Había una vez en Hollywood", "2019-07-26", { character: "Cliff Booth", vote_count: 14000 }),
      movie(1, "The Trainer", "2024-09-01", { character: "Brad Pitt" }),
      movie(2, "Full Frontal", "2002-08-02", { character: "Brad Pitt / Self" }),
      movie(3, "Final Cut: Hölgyeim és uraim", "2012-05-01", { character: "(archive footage)" }),
      movie(4, "¿Quieres ser John Malkovich?", "1999-10-29", { character: "Brad Pitt (uncredited)" }),
      movie(5, "Less Than Zero", "1987-11-06", { character: "Partygoer / Preppie Kid at Fight (uncredited)" }),
      movie(6, "'Ocean's Eleven': The Look of the Con", "2002-05-07", { character: "Self", video: true }),
      tv(1910, "Dallas", "1978-04-02", { character: "Randy", episode_count: 4, first_credit_air_date: "1987-12-11" }),
      movie(7, "The Riders", "2027-03-25", { character: "Fred Scully" }),
      movie(8, "Ocean's Fourteen", "", { character: "Rusty Ryan" }),
      movie(9, "El corazón de la bestia", "2026-09-19", { character: "James Belmont" }),
    ],
    crew: [],
  };
  const fincher: TmdbCombinedCredits = {
    cast: [
      movie(20, "The Girl with the Dragon Tattoo: Post-Production", "2012-01-10", { character: "", genre_ids: [99] }),
      movie(21, "Logorama", "2009-05-01", { character: "Pringles Original (voice)", genre_ids: [16, 80, 35, 28] }),
    ],
    crew: [
      movie(1949, "Zodíaco", "2007-03-02", { job: "Director" }),
      movie(10, "Madonna: The Immaculate Collection", "1990-11-13", { job: "Director", video: true }),
      movie(11, "Michael Jackson: Dangerous - The Short Films", "1993-11-23", { job: "Director", video: true }),
      movie(12, "Aerosmith: Big Ones You Can Look At", "1994-11-22", { job: "Director", video: true }),
      movie(13, "Madonna: The Video Collection 93:99", "1999-11-23", { job: "Director", video: true }),
      movie(14, "THE FURTHER MIS-ADVENTURES OF CLIFF BOOTH", "2026-11-25", { job: "Director" }),
      movie(15, "Bitterroot", "", { job: "Director" }),
    ],
  };
  const today = "2026-10-17";
  const none = { director: 0, reparto: 0, fotografia: 0, guion: 0, musica: 0 };

  it("marks appearances instead of dropping them, and dates series by the first episode", () => {
    const entries = parseFilmography(pitt, "reparto", "Brad Pitt");
    const aside = Object.fromEntries(entries.map((entry) => [entry.name, entry.aside]));
    assert.equal(aside["The Trainer"], "self");
    assert.equal(aside["Full Frontal"], "self");
    assert.equal(aside["Final Cut: Hölgyeim és uraim"], "archive");
    assert.equal(aside["¿Quieres ser John Malkovich?"], "uncredited");
    assert.equal(aside["Less Than Zero"], "uncredited");
    assert.equal(aside["Había una vez en Hollywood"], null);
    assert.equal(aside["'Ocean's Eleven': The Look of the Con"], undefined, "«Self» making-ofs stay out");
    const dallas = entries.find((entry) => entry.name === "Dallas");
    assert.equal(dallas?.year, 1987);
    assert.equal(entries.find((entry) => entry.tmdbId === 466420)?.votes, 14000);
  });

  it("splits the work, the announced titles and «Otras apariciones»", () => {
    const summary = summarizeFilmography(
      { id: 287, name: "Brad Pitt", profilePath: null, department: "Acting" },
      "reparto",
      parseFilmography(pitt, "reparto", "Brad Pitt"),
      { today },
    );
    assert.deepEqual(summary.entries.map((entry) => entry.name), [
      "El corazón de la bestia",
      "Había una vez en Hollywood",
      "Dallas",
    ]);
    assert.deepEqual(summary.upcoming.map((entry) => entry.name), ["The Riders", "Ocean's Fourteen"]);
    assert.equal(summary.others.length, 5);
    assert.deepEqual(summary.years, { from: 1987, to: 2026 }, "no 1978, no 2027");
    assert.equal(summary.movies + summary.series, 3);
    assert.equal(summary.roles.reparto, 3);
  });

  it("moves Fincher's music videos aside and keeps the next release first", () => {
    const summary = summarizeFilmography(
      { id: 7467, name: "David Fincher", profilePath: null, department: "Directing" },
      "director",
      parseFilmography(fincher, "director", "David Fincher"),
      { today },
    );
    assert.deepEqual(summary.entries.map((entry) => entry.name), ["Zodíaco"]);
    const cast = parseFilmography(fincher, "reparto", "David Fincher");
    assert.equal(cast.find((entry) => entry.tmdbId === 20)?.aside, "self", "a making-of without a character");
    assert.equal(cast.find((entry) => entry.tmdbId === 21)?.aside, null);
    assert.equal(summary.others.length, 4);
    assert.ok(summary.others.every((entry) => entry.aside === "video"));
    assert.deepEqual(
      summary.upcoming.map((entry) => entry.date),
      ["2026-11-25", null],
    );
  });

  it("offers a role in the menu only with enough work", () => {
    const roles = countRoles({ ...fincher, cast: pitt.cast }, "Brad Pitt", today);
    assert.deepEqual(roles, { director: 1, reparto: 3, fotografia: 0, guion: 0, musica: 0 });
    assert.deepEqual(menuRoles({ role: "director", roles }), ["director", "reparto"]);
    assert.deepEqual(menuRoles({ role: "director", roles: { ...none, director: 23, reparto: 2 } }), ["director"]);
    assert.deepEqual(
      menuRoles({ role: "director", roles: { ...none, director: 46, reparto: 76 } }),
      ["director", "reparto"],
    );
  });

  it("reads who wrote and who scored a film from the crew (FIL-131)", () => {
    const crew = [
      movie(1, "Escrita", "2010-01-01", { job: "Screenplay" }),
      movie(1, "Escrita", "2010-01-01", { job: "Story" }),
      movie(2, "Adaptada", "2012-01-01", { job: "Novel" }),
      movie(3, "Con música", "2014-01-01", { job: "Original Music Composer" }),
      movie(4, "Canción", "2015-01-01", { job: "Songs" }),
    ];
    assert.deepEqual(parseFilmography({ crew }, "guion").map((entry) => entry.name), ["Escrita"]);
    assert.deepEqual(parseFilmography({ crew }, "musica").map((entry) => entry.name), ["Con música"]);
    assert.deepEqual(countRoles({ crew }, "X", today), { ...none, guion: 1, musica: 1 });
  });

  it("offers Guion to someone filed under Directing whose work is mostly writing (FIL-131)", () => {
    const sorkin = { ...none, director: 8, reparto: 3, guion: 20 };
    assert.deepEqual(
      menuRoles({ role: "director", roles: sorkin, person: { department: "Directing" } }),
      ["director", "reparto", "guion"],
    );
  });

  it("offers Guion and Música to the people known for them, not to a director who also writes (FIL-131)", () => {
    const roles = { ...none, director: 12, reparto: 4, guion: 11, musica: 5 };
    const known = (department: string | null) => ({ person: { department } });
    assert.deepEqual(menuRoles({ role: "director", roles, ...known("Directing") }), ["director", "reparto"]);
    assert.deepEqual(menuRoles({ role: "guion", roles, ...known("Writing") }), ["director", "reparto", "guion"]);
    assert.deepEqual(menuRoles({ role: "director", roles, ...known("Writing") }), ["director", "reparto", "guion"]);
    assert.deepEqual(menuRoles({ role: "musica", roles, ...known("Sound") }), ["director", "reparto", "musica"]);
    // Opened in that role, it stays in the menu; someone TMDB files nowhere we know keeps every role.
    assert.deepEqual(menuRoles({ role: "guion", roles, ...known("Directing") }), ["director", "reparto", "guion"]);
    assert.deepEqual(menuRoles({ role: "director", roles, ...known("Editing") }), ["director", "reparto", "guion", "musica"]);
  });

  it("moves to the role with the most work only when the asked one has none (FIL-131)", () => {
    assert.equal(roleWithWork("director", { ...none, reparto: 40, guion: 3 }), "reparto");
    assert.equal(roleWithWork("director", { ...none, director: 1, reparto: 40 }), "director");
    assert.equal(roleWithWork("fotografia", none), "fotografia");
  });
});

describe("person summary copy", () => {
  const person = { id: 7467, name: "David Fincher", profilePath: null, department: "Directing" };

  it("counts films and series and the active years", () => {
    const summary = summarizeFilmography(person, "director", parseFilmography(credits, "director"));
    assert.equal(summary.movies, 3);
    assert.equal(summary.series, 2);
    assert.deepEqual(summary.years, { from: 1995, to: 2020 });
    assert.equal(personRoleLine(summary), "Director · 3 películas · 2 series");
    assert.equal(personYearsLabel(summary.years), "1995–2020");
  });

  it("words the other roles by titles", () => {
    assert.equal(personRoleLine({ role: "reparto", movies: 1, series: 0 }), "Reparto · 1 título");
    assert.equal(
      personRoleLine({ role: "fotografia", movies: 30, series: 2 }),
      "Dirección de fotografía · 32 títulos",
    );
    assert.equal(personRoleLine({ role: "director", movies: 1, series: 0 }), "Director · 1 película");
    assert.equal(personYearsLabel({ from: 2001, to: 2001 }), "2001");
    assert.equal(personYearsLabel(null), null);
  });
});

describe("isRealDirectorFor (FIL-I22-5)", () => {
  it("wants a photo, or the whole name typed", () => {
    assert.equal(isRealDirectorFor({ name: "David Fincher", profilePath: "/x.jpg" }, "fincher"), true);
    assert.equal(isRealDirectorFor({ name: "David Fincher", profilePath: null }, "david fincher"), true);
    assert.equal(isRealDirectorFor({ name: "Stan Severance", profilePath: null }, "severance"), false);
    assert.equal(isRealDirectorFor({ name: "David Fincher", profilePath: "/x.jpg" }, "severance"), false);
  });
});

describe("personNameMatchesQuery", () => {
  it("matches full names and the surname alone, without accents or case", () => {
    assert.equal(personNameMatchesQuery("David Fincher", "david fincher"), true);
    assert.equal(personNameMatchesQuery("David Fincher", "  FINCHER "), true);
    assert.equal(personNameMatchesQuery("Alejandro González Iñárritu", "gonzalez inarritu"), true);
    assert.equal(personNameMatchesQuery("Pedro Almodóvar", "almodovar"), true);
  });

  it("rejects first names alone, typos and extra words", () => {
    assert.equal(personNameMatchesQuery("David Fincher", "david"), false);
    assert.equal(personNameMatchesQuery("David Fincher", "fincer"), false);
    assert.equal(personNameMatchesQuery("David Fincher", "david fincher movies"), false);
    assert.equal(personNameMatchesQuery("David Fincher", ""), false);
  });
});

describe("resolvePersonQuery", () => {
  const hit = (id: number, name: string) => ({ id, name, profilePath: null, popularity: 1 });

  it("opens the person when exactly one name matches", () => {
    const result = resolvePersonQuery([hit(1, "David Fincher"), hit(2, "Davida Fincherson")], "david fincher");
    assert.equal(result.kind, "person");
    assert.equal(result.kind === "person" ? result.hit.id : null, 1);
  });

  it("asks to choose when several match, or none match by name", () => {
    const ambiguous = resolvePersonQuery(
      [hit(1, "Wes Anderson"), hit(2, "Paul Thomas Anderson"), hit(3, "Roy Andersson")],
      "anderson",
    );
    assert.equal(ambiguous.kind, "choose");
    assert.deepEqual(ambiguous.kind === "choose" ? ambiguous.hits.map((h) => h.id) : [], [1, 2]);
    const loose = resolvePersonQuery([hit(1, "David Fincher")], "fincer");
    assert.equal(loose.kind, "choose");
  });

  it("opens the one everybody means when the other of that name is someone TMDB knows nothing about", () => {
    const brad = { id: 287, name: "Brad Pitt", profilePath: "/b.jpg", popularity: 30 };
    const other = { id: 9001, name: "Brad Pitt", profilePath: null, popularity: 0.1 };
    const result = resolvePersonQuery([brad, other], "brad pitt");
    assert.equal(result.kind === "person" ? result.hit.id : null, 287);
    // Two known people of that name are still a choice.
    const twin = { id: 9002, name: "Brad Pitt", profilePath: "/c.jpg", popularity: 2 };
    assert.equal(resolvePersonQuery([brad, twin, other], "brad pitt").kind, "choose");
    // A longer name that holds the same words is another person, not a doubt.
    const patrick = { id: 9004, name: "Brad Patrick Pitt", profilePath: "/p.jpg", popularity: 3 };
    const named = resolvePersonQuery([brad, patrick, other], "Brad Pitt");
    assert.equal(named.kind === "person" ? named.hit.id : null, 287);
    assert.equal(resolvePersonQuery([brad, patrick], "pitt").kind, "choose");
    // Only obscure ones: a choice among them.
    assert.equal(resolvePersonQuery([other, { ...other, id: 9003 }], "brad pitt").kind, "choose");
  });

  it("is empty with nobody", () => {
    assert.equal(resolvePersonQuery([], "zzz").kind, "none");
  });
});

describe("the people of Buscar's «Persona» filter (FIL-131)", () => {
  it("keeps every department and says what each is known for", () => {
    const hits = toPersonHits([
      { id: 287, name: " Brad Pitt ", known_for_department: "Acting", profile_path: "/b.jpg", popularity: 30 },
      { id: 151, name: "Roger Deakins", known_for_department: "Camera" },
      { id: 947, name: "Hans Zimmer", known_for_department: "Sound" },
      { id: 5, name: "", known_for_department: "Acting" },
      { id: 6, name: "Alguien" },
    ]);
    assert.deepEqual(hits.map((hit) => hit.id), [287, 151, 947, 6]);
    assert.deepEqual(hits[0], { id: 287, name: "Brad Pitt", profilePath: "/b.jpg", popularity: 30, department: "Acting" });
    assert.deepEqual(hits.map((hit) => departmentLabel(hit.department)), ["Actuación", "Fotografía", "Música y sonido", null]);
    assert.deepEqual(hits.map((hit) => roleForDepartment(hit.department)), ["reparto", "fotografia", "musica", "director"]);
  });

  it("opens each kind of person in their own role", () => {
    assert.equal(roleForDepartment("Directing"), "director");
    assert.equal(roleForDepartment("Writing"), "guion");
    assert.equal(roleForDepartment("Production"), "director");
    assert.equal(roleForDepartment(null), "director");
  });

  it("reads the filter from the URL by its name and by its old one", () => {
    assert.equal(isPersonTipo("persona"), true);
    assert.equal(isPersonTipo("director"), true);
    assert.equal(isPersonTipo("serie"), false);
    assert.equal(isPersonTipo(undefined), false);
  });
});

describe("directors TMDB files under another department (FIL-130)", () => {
  const person = (id: number, name: string, known_for_department: string) => ({ id, name, known_for_department });
  const people = [
    person(190, "Clint Eastwood", "Acting"),
    person(58225, "Scott Eastwood", "Acting"),
    person(7, "Andrew Stanton", "Directing"),
    person(8, "Clint Howard", "Acting"),
  ];

  it("looks up the people the typed words name, not the ones known for Directing", () => {
    assert.deepEqual(directorCandidates(people, "Clint eastwood").map((p) => p.id), [190]);
    assert.deepEqual(directorCandidates(people, "eastwood").map((p) => p.id), [190, 58225]);
    assert.deepEqual(directorCandidates(people, "stanton"), []);
  });

  it("looks nobody up for a first name alone, and at most four people", () => {
    assert.deepEqual(directorCandidates(people, "clint"), []);
    const many = Array.from({ length: 9 }, (_, index) => person(index + 1, `Ana ${index} Eastwood`, "Acting"));
    assert.equal(directorCandidates(many, "eastwood").length, 4);
  });

  it("counts a released film or series as directing, not a music video or an announced film", () => {
    const today = "2026-12-25";
    const directed = (extra: object, date = "1992-08-07") => ({
      cast: [movie(1, "Gran Torino", "2008-12-12", { character: "Walt" })],
      crew: [movie(2, "Unforgiven", date, { job: "Director", ...extra })],
    });
    assert.equal(hasDirectedWork(directed({}), "Clint Eastwood", today), true);
    assert.equal(hasDirectedWork(directed({ video: true }), "Clint Eastwood", today), false);
    assert.equal(hasDirectedWork(directed({}, "2027-05-01"), "Clint Eastwood", today), false);
    assert.equal(hasDirectedWork({ cast: directed({}).cast, crew: [movie(3, "Cry Macho", "2021-09-17", { job: "Producer" })] }, "Clint Eastwood", today), false);
    assert.equal(hasDirectedWork(null, "Clint Eastwood", today), false);
  });
});

describe("buildPersonSearchHref", () => {
  it("keeps the query and mode for back/forward and encodes the name", () => {
    assert.equal(
      buildPersonSearchHref({ personId: 7467, role: "director", name: "David Fincher", query: "fincher", mode: "person" }),
      "/buscar?q=fincher&tipo=persona&persona=7467&rol=director&nombre=David+Fincher",
    );
    assert.equal(
      buildPersonSearchHref({ personId: 1, role: "reparto" }),
      "/buscar?persona=1&rol=reparto",
    );
  });

  it("keeps the chip and the Diario day of the search it was opened from (FIL-149)", () => {
    assert.equal(
      buildPersonSearchHref({ personId: 1, role: "reparto", query: "", mode: "titles", kind: "SERIES", watchedDate: "2026-12-20", watchedDestination: true }),
      "/buscar?tipo=serie&persona=1&rol=reparto&fecha=2026-12-20&destino=visto",
    );
    // «Persona» wins over the kind chip, and logging today has no date.
    assert.equal(
      buildPersonSearchHref({ personId: 1, role: "reparto", mode: "person", kind: "SERIES", watchedDestination: true }),
      "/buscar?tipo=persona&persona=1&rol=reparto&destino=visto",
    );
  });
});
