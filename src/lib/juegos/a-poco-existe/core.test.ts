import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advance,
  APE_PER_SEAT,
  APE_PLOT_MAX,
  APE_TIMING,
  APE_TITLE_MAX,
  apply,
  buildDeck,
  isApeAction,
  isOver,
  scoresOf,
  shownFilmIds,
  start,
  view,
  type ApeAction,
  type ApeCard,
  type ApeFilm,
  type ApeSeat,
  type ApeState,
  type ApeVote,
} from "@/lib/juegos/a-poco-existe/core";
import { seededRandom } from "@/lib/juegos/seed";

const NAMES = ["Ana", "Beto", "Caro", "Dani", "Eli", "Fer", "Gabo", "Hugo"];
const seatsOf = (count: number): ApeSeat[] =>
  NAMES.slice(0, count).map((name, index) => ({
    id: `s${index}`,
    name,
    critter: index,
    seat: index,
  }));
const FILMS: ApeFilm[] = Array.from({ length: 40 }, (_, index) => ({
  tmdbId: 1000 + index,
  title: `Real ${index}`,
  plot: `Trama real ${index}.`,
  year: 1950 + index,
}));
const CONTENT = { films: FILMS };
const T0 = 1_000_000;

const invent = (state: ApeState, seatId: string, n: number, now = T0 + 1) =>
  apply(
    state,
    seatId,
    {
      type: "invent",
      title: `Invento ${seatId}-${n}`,
      plot: `De qué trata ${seatId}-${n}.`,
    },
    now,
  );

/** A game at its first vote; `sent[i]` is how many films seat i sent (default: both). */
const toVote = (count: number, seed = "semilla", sent: number[] = []) => {
  let state = apply(
    start(seatsOf(count), seed, CONTENT),
    "s0",
    { type: "begin" },
    T0,
  );
  for (const [index, seat] of state.seats.entries()) {
    for (let n = 0; n < (sent[index] ?? APE_PER_SEAT); n += 1)
      state = invent(state, seat.id, n);
  }
  return state.phase === "write" ? advance(state, state.deadline!) : state;
};

const truthOf = (card: ApeCard): ApeVote =>
  card.kind === "real" ? "exists" : "invented";
const authorOf = (card: ApeCard) =>
  card.kind === "invented" ? card.author : null;

/** Everyone who may vote says `pick(seatId, card)`; returns the state at the reveal. */
const voteAll = (
  state: ApeState,
  pick: (seatId: string, card: ApeCard) => ApeVote | null,
  now = T0 + 2,
) => {
  const card = state.deck[state.turn]!;
  let next = state;
  for (const seat of state.seats) {
    const vote = seat.id === authorOf(card) ? null : pick(seat.id, card);
    if (vote)
      next = apply(
        next,
        seat.id,
        { type: "vote", card: state.turn, vote },
        now,
      );
  }
  return next.phase === "vote" ? advance(next, next.deadline!) : next;
};

const playOut = (
  state: ApeState,
  pick: (seatId: string, card: ApeCard) => ApeVote | null,
) => {
  let next = state;
  while (next.phase === "vote") {
    next = voteAll(next, pick);
    next = apply(next, "s0", { type: "next", card: next.turn }, T0 + 3);
  }
  return next;
};

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("¿A poco existe?: empezar", () => {
  it("is for 3 to 8 people with different ids", () => {
    assert.throws(() => start(seatsOf(2), "x", CONTENT), RangeError);
    assert.throws(
      () =>
        start(
          [...seatsOf(8), { id: "s9", name: "Ivo", critter: 9, seat: 8 }],
          "x",
          CONTENT,
        ),
      RangeError,
    );
    assert.throws(
      () => start([...seatsOf(2), { ...seatsOf(1)[0]! }], "x", CONTENT),
      RangeError,
    );
    assert.equal(start(seatsOf(3), "x", CONTENT).phase, "rules");
    assert.equal(start(seatsOf(8), "x", CONTENT).phase, "rules");
  });

  it("gives the same game for the same seed and plays, and plain JSON", () => {
    const one = playOut(toVote(5, "noche"), (seatId, card) =>
      seatId < "s3" ? truthOf(card) : "exists",
    );
    const two = playOut(toVote(5, "noche"), (seatId, card) =>
      seatId < "s3" ? truthOf(card) : "exists",
    );
    assert.deepEqual(one, two);
    assert.deepEqual(json(one), one);
    assert.notDeepEqual(toVote(5, "otra").deck, toVote(5, "noche").deck);
  });

  it("waits on the rules until anyone taps «Empezar»", () => {
    const state = start(seatsOf(4), "x", CONTENT);
    assert.equal(state.deadline, null);
    assert.equal(advance(state, T0 * 9), state);
    assert.equal(apply(state, "nadie", { type: "begin" }, T0), state);
    const writing = apply(state, "s2", { type: "begin" }, T0);
    assert.equal(writing.phase, "write");
    assert.equal(writing.deadline, T0 + APE_TIMING.writeMs);
    assert.equal(apply(writing, "s1", { type: "begin" }, T0 + 5), writing);
  });
});

describe("¿A poco existe?: inventar", () => {
  const writing = () =>
    apply(start(seatsOf(3), "x", CONTENT), "s0", { type: "begin" }, T0);

  it("tidies what was typed and cuts it to size", () => {
    const state = apply(
      writing(),
      "s0",
      {
        type: "invent",
        title: `  El   perro\n${"x".repeat(100)}`,
        plot: `\tUn chihuahua ${"y".repeat(300)}  `,
      },
      T0 + 1,
    );
    const [sent] = state.inventions.s0!;
    assert.ok(sent!.title.startsWith("El perro x"));
    assert.equal([...sent!.title].length, APE_TITLE_MAX);
    assert.equal([...sent!.plot].length, APE_PLOT_MAX);
  });

  it("ignores a film without title or plot, a third film and anything malformed", () => {
    const state = writing();
    assert.equal(
      apply(
        state,
        "s0",
        { type: "invent", title: "   ", plot: "Algo" },
        T0 + 1,
      ),
      state,
    );
    assert.equal(
      apply(state, "s0", { type: "invent", title: "Algo", plot: "" }, T0 + 1),
      state,
    );
    assert.equal(
      apply(
        state,
        "s0",
        { type: "invent", title: 7, plot: null } as unknown as ApeAction,
        T0 + 1,
      ),
      state,
    );
    assert.equal(
      apply(state, "s0", { type: "trampa" } as unknown as ApeAction, T0 + 1),
      state,
    );
    const two = invent(invent(state, "s0", 0), "s0", 1);
    assert.equal(invent(two, "s0", 2), two);
    assert.equal(two.inventions.s0!.length, 2);
  });

  it("moves on as soon as everyone sent both", () => {
    let state = writing();
    for (const seatId of ["s0", "s1", "s2"])
      state = invent(invent(state, seatId, 0), seatId, 1);
    assert.equal(state.phase, "vote");
    assert.equal(state.turn, 0);
    assert.equal(state.deadline, T0 + 1 + APE_TIMING.voteMs);
  });

  it("when time runs out, each person puts in what they finished", () => {
    let state = invent(writing(), "s0", 0);
    state = invent(invent(state, "s1", 0), "s1", 1);
    assert.equal(advance(state, state.deadline! - 1), state);
    const voting = advance(state, state.deadline!);
    assert.equal(voting.phase, "vote");
    const authors = voting.deck.flatMap((card) =>
      card.kind === "invented" ? [card.author] : [],
    );
    assert.deepEqual([...authors].sort(), ["s0", "s1"]);
    // A film sent after the bell does not count.
    assert.equal(
      invent(state, "s2", 0, state.deadline! + 1).inventions.s2!.length,
      0,
    );
  });
});

describe("¿A poco existe?: el mazo", () => {
  const countBy = (deck: readonly ApeCard[]) => {
    const count = new Map<string, number>();
    for (const card of deck)
      if (card.kind === "invented")
        count.set(card.author, (count.get(card.author) ?? 0) + 1);
    return count;
  };

  it("shows the same number of inventions of everyone who wrote, for every table and seed", () => {
    for (let count = 3; count <= 8; count += 1) {
      for (let round = 0; round < 60; round += 1) {
        const random = seededRandom(`mazo-${count}-${round}`);
        const sent = Array.from({ length: count }, () =>
          round % 3 === 0 ? 2 : Math.floor(random() * 3),
        );
        const state = toVote(count, `s-${count}-${round}`, sent);
        const shown = countBy(state.deck);
        const writers = sent.filter((n) => n > 0);
        const expected =
          writers.length === 0 ? 0 : Math.min(count <= 4 ? 2 : 1, ...writers);
        for (const [index, seat] of state.seats.entries()) {
          assert.equal(
            shown.get(seat.id) ?? 0,
            sent[index]! > 0 ? expected : 0,
            `mesa de ${count}, ronda ${round}, ${seat.id}`,
          );
        }
        // Each one comes from what its author really sent, and none twice.
        const texts = state.deck
          .filter((card) => card.kind === "invented")
          .map((card) => card.title);
        assert.equal(new Set(texts).size, texts.length);
        for (const card of state.deck) {
          if (card.kind === "invented")
            assert.ok(
              state.inventions[card.author]!.some(
                (each) => each.title === card.title,
              ),
            );
        }
      }
    }
  });

  it("deals real films for about half, never the same count every night", () => {
    for (let count = 3; count <= 8; count += 1) {
      const reals = new Set<number>();
      for (let round = 0; round < 60; round += 1) {
        const state = toVote(count, `r-${count}-${round}`);
        const invented = state.deck.filter(
          (card) => card.kind === "invented",
        ).length;
        const real = state.deck.length - invented;
        const half = Math.max(invented, 10 - invented);
        assert.ok(
          real >= half - 1 && real <= half + 2,
          `mesa de ${count}: ${real} de verdad con ${invented} inventadas`,
        );
        assert.ok(state.deck.length >= 9 && state.deck.length <= 18);
        assert.equal(new Set(shownFilmIds(state)).size, real);
        reals.add(real);
      }
      assert.ok(
        reals.size >= 3,
        `mesa de ${count}: la cuenta de verdaderas no varía`,
      );
    }
  });

  it("does not put two films by the same person back to back", () => {
    for (let round = 0; round < 80; round += 1) {
      const deck = toVote(3 + (round % 2), `v-${round}`).deck;
      for (let index = 1; index < deck.length; index += 1) {
        const author = authorOf(deck[index]!);
        assert.ok(
          author === null || author !== authorOf(deck[index - 1]!),
          `semilla v-${round}`,
        );
      }
    }
  });

  it("still deals a game when nobody wrote anything, and ends at once without films", () => {
    const empty = toVote(4, "nadie", [0, 0, 0, 0]);
    assert.equal(empty.phase, "vote");
    assert.ok(empty.deck.every((card) => card.kind === "real"));
    const bare = advance(
      apply(start(seatsOf(3), "x", { films: [] }), "s0", { type: "begin" }, T0),
      T0 + APE_TIMING.writeMs,
    );
    assert.equal(bare.phase, "end");
    assert.deepEqual(buildDeck(bare), []);
    assert.equal(view(bare, { kind: "screen" }).phase, "end");
  });
});

describe("¿A poco existe?: votar y relojes", () => {
  it("the author cannot vote on their own film; they can only pretend", () => {
    let state = toVote(4, "autor");
    while (state.deck[state.turn]!.kind !== "invented")
      state = apply(
        voteAll(state, () => "exists"),
        "s0",
        { type: "next", card: state.turn },
        T0 + 3,
      );
    const author = authorOf(state.deck[state.turn]!)!;
    assert.equal(
      apply(
        state,
        author,
        { type: "vote", card: state.turn, vote: "exists" },
        T0 + 2,
      ),
      state,
    );
    const other = state.seats.find((seat) => seat.id !== author)!.id;
    assert.equal(
      apply(state, other, { type: "bluff", card: state.turn }, T0 + 2),
      state,
    );
    const bluffed = apply(
      state,
      author,
      { type: "bluff", card: state.turn },
      T0 + 2,
    );
    assert.deepEqual(bluffed.deck[bluffed.turn]!.bluffed, [author]);
    assert.deepEqual(bluffed.deck[bluffed.turn]!.votes, {});
    assert.equal(
      apply(bluffed, author, { type: "bluff", card: state.turn }, T0 + 2),
      bluffed,
    );
  });

  it("a vote can change while the vote is open, and it closes when everyone who may vote did", () => {
    const state = toVote(3, "cambia");
    const card = state.deck[0]!;
    const [first, ...rest] = state.seats.filter(
      (seat) => seat.id !== authorOf(card),
    );
    let next = apply(
      state,
      first!.id,
      { type: "vote", card: 0, vote: "exists" },
      T0 + 2,
    );
    next = apply(
      next,
      first!.id,
      { type: "vote", card: 0, vote: "invented" },
      T0 + 3,
    );
    assert.equal(next.phase, "vote");
    assert.equal(next.deck[0]!.votes[first!.id], "invented");
    for (const seat of rest)
      next = apply(
        next,
        seat.id,
        { type: "vote", card: 0, vote: "exists" },
        T0 + 4,
      );
    assert.equal(next.phase, "reveal");
    assert.equal(next.deadline, T0 + 4 + APE_TIMING.revealMs);
    // Too late to change.
    assert.equal(
      apply(next, first!.id, { type: "vote", card: 0, vote: "exists" }, T0 + 5),
      next,
    );
  });

  it("ignores a vote for another card or with another word", () => {
    const state = toVote(3, "otra");
    const voter = state.seats.find(
      (seat) => seat.id !== authorOf(state.deck[0]!),
    )!.id;
    assert.equal(
      apply(state, voter, { type: "vote", card: 1, vote: "exists" }, T0 + 2),
      state,
    );
    assert.equal(
      apply(
        state,
        voter,
        { type: "vote", card: 0, vote: "quizá" } as unknown as ApeAction,
        T0 + 2,
      ),
      state,
    );
  });

  it("time closes the vote, then the reveal, and a late play lands on the new phase", () => {
    const state = toVote(4, "reloj");
    assert.equal(advance(state, state.deadline! - 1), state);
    const voter = state.seats.find(
      (seat) => seat.id !== authorOf(state.deck[0]!),
    )!.id;
    const late = apply(
      state,
      voter,
      { type: "vote", card: 0, vote: "exists" },
      state.deadline!,
    );
    assert.equal(late.phase, "reveal");
    assert.deepEqual(late.deck[0]!.votes, {});
    const second = advance(late, late.deadline!);
    assert.equal(second.phase, "vote");
    assert.equal(second.turn, 1);
    assert.equal(second.deadline, late.deadline! + APE_TIMING.voteMs);
  });

  it("«Siguiente» only skips the reveal it was tapped on", () => {
    const reveal = voteAll(toVote(3, "salta"), () => "exists");
    assert.equal(reveal.phase, "reveal");
    assert.equal(
      apply(reveal, "s1", { type: "next", card: 3 }, T0 + 3),
      reveal,
    );
    const voting = apply(reveal, "s1", { type: "next", card: 0 }, T0 + 3);
    assert.equal(voting.phase, "vote");
    assert.equal(
      apply(voting, "s2", { type: "next", card: 0 }, T0 + 3),
      voting,
    );
    assert.equal(apply(voting, "s2", { type: "finish" }, T0 + 3), voting);
  });

  it("after the last film: scoreboard, then the final, which stays", () => {
    let state = toVote(3, "fin");
    while (state.turn + 1 < state.deck.length || state.phase === "vote") {
      state =
        state.phase === "vote"
          ? voteAll(state, () => "exists")
          : apply(state, "s0", { type: "next", card: state.turn }, T0 + 3);
    }
    assert.equal(state.phase, "reveal");
    // A double tap on the last «Siguiente» does not skip the scoreboard.
    const scores = apply(
      apply(state, "s0", { type: "next", card: state.turn }, T0 + 3),
      "s1",
      { type: "next", card: state.turn },
      T0 + 3,
    );
    assert.equal(scores.phase, "scores");
    assert.equal(isOver(scores), false);
    assert.equal(advance(scores, scores.deadline!).phase, "end");
    const end = apply(scores, "s2", { type: "finish" }, T0 + 4);
    assert.equal(end.phase, "end");
    assert.equal(end.deadline, null);
    assert.equal(isOver(end), true);
    assert.equal(advance(end, T0 * 99), end);
    assert.equal(apply(end, "s0", { type: "finish" }, T0 + 5), end);
  });

  it("knows an action from anything else", () => {
    assert.ok(isApeAction({ type: "vote", card: 0, vote: "exists" }));
    assert.ok(isApeAction({ type: "invent", title: "a", plot: "b" }));
    for (const junk of [
      null,
      4,
      "begin",
      {},
      { type: "vote", card: "0", vote: "exists" },
      { type: "vote", card: 0 },
      { type: "next" },
      { type: "invent", title: "a" },
    ]) {
      assert.equal(isApeAction(junk), false);
    }
  });
});

describe("¿A poco existe?: puntos", () => {
  it("gives 1 for a right vote and, to the author, 1 for each person who believed it", () => {
    // s0 always believes, s1 never does, s2 is always right, s3 never votes.
    const end = playOut(toVote(4, "puntos"), (seatId, card) =>
      seatId === "s0"
        ? "exists"
        : seatId === "s1"
          ? "invented"
          : seatId === "s2"
            ? truthOf(card)
            : null,
    );
    assert.equal(end.phase, "scores");
    const real = end.deck.filter((card) => card.kind === "real").length;
    const by = (author: string) =>
      end.deck.filter((card) => authorOf(card) === author).length;
    const others = (author: string) =>
      end.deck.filter(
        (card) => card.kind === "invented" && card.author !== author,
      ).length;
    const table = Object.fromEntries(
      scoresOf(end).map((row) => [row.seatId, row]),
    );
    // s0's films fool nobody (s0 is the only believer and may not vote on them).
    assert.deepEqual(
      { right: table.s0!.right, fooled: table.s0!.fooled },
      { right: real, fooled: 0 },
    );
    assert.deepEqual(
      { right: table.s1!.right, fooled: table.s1!.fooled },
      { right: others("s1"), fooled: by("s1") },
    );
    assert.deepEqual(
      { right: table.s2!.right, fooled: table.s2!.fooled },
      { right: real + others("s2"), fooled: by("s2") },
    );
    assert.deepEqual(
      { right: table.s3!.right, fooled: table.s3!.fooled },
      { right: 0, fooled: by("s3") },
    );
    for (const row of scoresOf(end))
      assert.equal(row.total, row.right + row.fooled);
  });

  it("orders the table best first and lets ties share a place", () => {
    const end = playOut(toVote(5, "empate"), (seatId, card) =>
      seatId === "s4" ? null : truthOf(card),
    );
    const table = scoresOf(end);
    assert.deepEqual(
      table.map((row) => row.place),
      [1, 1, 1, 1, 5],
    );
    assert.deepEqual(
      table.map((row) => row.seatId),
      ["s0", "s1", "s2", "s3", "s4"],
    );
    const final = view(apply(end, "s0", { type: "finish" }, T0 + 9), {
      kind: "screen",
    });
    assert.ok(final.phase === "end");
    assert.deepEqual(final.awards.winners, ["s0", "s1", "s2", "s3"]);
    assert.equal(final.awards.liar, null);
    assert.equal(final.awards.nose!.seats.length, 4);
  });

  it("does not count the film on screen until it is uncovered", () => {
    const state = toVote(3, "tapada");
    const voter = state.seats.find(
      (seat) => seat.id !== authorOf(state.deck[0]!),
    )!.id;
    const voted = apply(
      state,
      voter,
      { type: "vote", card: 0, vote: truthOf(state.deck[0]!) },
      T0 + 2,
    );
    assert.ok(scoresOf(voted).every((row) => row.total === 0));
    const reveal = advance(voted, voted.deadline!);
    assert.equal(
      scoresOf(reveal).find((row) => row.seatId === voter)!.total,
      1,
    );
    const mine = view(reveal, { kind: "seat", seatId: voter })!;
    assert.ok(mine.phase === "reveal");
    assert.equal(mine.gained, 1);
    assert.equal(mine.total, 1);
  });

  it("names the lie that fooled the most", () => {
    const end = playOut(toVote(3, "mentira"), () => "exists");
    const final = view(apply(end, "s0", { type: "finish" }, T0 + 9), {
      kind: "screen",
    });
    assert.ok(final.phase === "end");
    assert.equal(final.awards.lies.length, 6);
    assert.ok(
      final.awards.lies.every((lie) => lie.believed === 2 && lie.voters === 2),
    );
    assert.deepEqual(final.awards.liar, {
      seats: ["s0", "s1", "s2"],
      fooled: 4,
    });
  });
});

describe("¿A poco existe?: lo que ve cada quien", () => {
  // `bluffed` is not here: a seat's view says whether that same seat pretended to vote.
  const SECRET_KEYS = [
    "kind",
    "author",
    "tmdbId",
    "year",
    "votes",
    "reserve",
    "inventions",
    "deck",
    "seed",
    "real",
  ];
  const viewers = (state: ApeState) => [
    { kind: "screen" } as const,
    ...state.seats.map((seat) => ({ kind: "seat", seatId: seat.id }) as const),
  ];

  it("a seat that is not in the game sees nothing", () => {
    assert.equal(view(toVote(3), { kind: "seat", seatId: "colado" }), null);
  });

  it("while writing, nobody sees what the others typed", () => {
    let state = apply(
      start(seatsOf(3), "x", CONTENT),
      "s0",
      { type: "begin" },
      T0,
    );
    state = invent(invent(state, "s0", 0), "s1", 0);
    const twin: ApeState = {
      ...state,
      inventions: {
        ...state.inventions,
        s1: [{ title: "Otro título secreto", plot: "Otra trama secreta." }],
      },
    };
    assert.deepEqual(
      view(twin, { kind: "screen" }),
      view(state, { kind: "screen" }),
    );
    assert.deepEqual(
      view(twin, { kind: "seat", seatId: "s0" }),
      view(state, { kind: "seat", seatId: "s0" }),
    );
    assert.ok(
      !JSON.stringify(view(twin, { kind: "seat", seatId: "s2" })).includes(
        "secret",
      ),
    );
    const mine = view(twin, { kind: "seat", seatId: "s1" })!;
    assert.ok(mine.phase === "write");
    assert.deepEqual(mine.mine, [
      { title: "Otro título secreto", plot: "Otra trama secreta." },
    ]);
    assert.deepEqual(mine.sent, { s0: 1, s1: 1, s2: 0 });
  });

  it("before the reveal a view has no field that tells the truth", () => {
    let state = toVote(5, "llaves");
    for (let card = 0; card < 4; card += 1) {
      for (const viewer of viewers(state)) {
        const seen = json(view(state, viewer)!) as unknown as Record<
          string,
          unknown
        >;
        // What is already uncovered (the film before) may say everything.
        delete seen.previous;
        const text = JSON.stringify(seen);
        for (const key of SECRET_KEYS)
          assert.ok(
            !text.includes(`"${key}"`),
            `${key} en la vista de ${JSON.stringify(viewer)}`,
          );
      }
      state = apply(
        voteAll(state, () => "exists"),
        "s0",
        { type: "next", card: state.turn },
        T0 + 3,
      );
    }
  });

  it("a real film and an invention look the same to everyone but the author", () => {
    const base = toVote(5, "gemelas");
    const face = {
      title: "La vaca que quería ser tren",
      plot: "Una vaca se escapa del rancho para seguir las vías.",
    };
    // The same film twice: real, with s1 voting; invented by s1, who pretends to vote.
    const real: ApeState = {
      ...base,
      deck: base.deck.map((card, index) =>
        index === 0
          ? {
              ...face,
              kind: "real",
              tmdbId: 1,
              year: 1999,
              votes: { s1: "invented", s3: "exists" },
              bluffed: [],
            }
          : card,
      ),
    };
    const fake: ApeState = {
      ...base,
      deck: base.deck.map((card, index) =>
        index === 0
          ? {
              ...face,
              kind: "invented",
              author: "s1",
              votes: { s3: "exists" },
              bluffed: ["s1"],
            }
          : card,
      ),
    };
    assert.deepEqual(
      view(fake, { kind: "screen" }),
      view(real, { kind: "screen" }),
    );
    for (const seatId of ["s0", "s2", "s3", "s4"]) {
      assert.deepEqual(
        view(fake, { kind: "seat", seatId }),
        view(real, { kind: "seat", seatId }),
        seatId,
      );
    }
    const author = view(fake, { kind: "seat", seatId: "s1" })!;
    assert.ok(author.phase === "vote");
    assert.deepEqual(
      { own: author.own, vote: author.vote, bluffed: author.bluffed },
      { own: true, vote: null, bluffed: true },
    );
    // And whose invention it is does not show either.
    const byOther: ApeState = {
      ...fake,
      deck: fake.deck.map((card, index) =>
        index === 0
          ? {
              ...face,
              kind: "invented",
              author: "s4",
              votes: { s3: "exists", s1: "exists" },
              bluffed: [],
            }
          : card,
      ),
    };
    for (const seatId of ["s0", "s2", "s3"]) {
      assert.deepEqual(
        view(byOther, { kind: "seat", seatId }),
        view(fake, { kind: "seat", seatId }),
        seatId,
      );
    }
  });

  it("nobody sees what the others voted, nor the films still to come", () => {
    const state = toVote(4, "votos");
    const card = state.deck[0]!;
    const [one, two] = state.seats.filter((seat) => seat.id !== authorOf(card));
    const voted = apply(
      state,
      one!.id,
      { type: "vote", card: 0, vote: "exists" },
      T0 + 2,
    );
    const flipped: ApeState = {
      ...voted,
      deck: voted.deck.map((each, index) =>
        index === 0 ? { ...each, votes: { [one!.id]: "invented" } } : each,
      ),
    };
    assert.deepEqual(
      view(flipped, { kind: "screen" }),
      view(voted, { kind: "screen" }),
    );
    assert.deepEqual(
      view(flipped, { kind: "seat", seatId: two!.id }),
      view(voted, { kind: "seat", seatId: two!.id }),
    );
    const screen = view(voted, { kind: "screen" });
    assert.ok(screen.phase === "vote");
    assert.deepEqual(screen.answered, [one!.id]);
    // Shuffle what is still face down: nothing on any screen moves.
    const reordered: ApeState = {
      ...voted,
      deck: [voted.deck[0]!, ...voted.deck.slice(1).reverse()],
      reserve: [...voted.reserve].reverse(),
    };
    for (const viewer of viewers(voted))
      assert.deepEqual(view(reordered, viewer), view(voted, viewer));
  });

  it("the reveal tells everyone the truth: the year of a real one, the author of an invention", () => {
    let state = toVote(4, "destape");
    const seen = { real: false, invented: false };
    while (state.phase === "vote" && !(seen.real && seen.invented)) {
      const card = state.deck[state.turn]!;
      const reveal = voteAll(state, (seatId) =>
        seatId === "s0" ? "exists" : "invented",
      );
      const screen = view(reveal, { kind: "screen" });
      assert.ok(screen.phase === "reveal");
      assert.equal(screen.result.n, state.turn + 1);
      assert.equal(screen.card.total, state.deck.length);
      if (card.kind === "real") {
        assert.ok(screen.result.real && screen.result.year === card.year);
        assert.deepEqual(screen.result.exists, ["s0"]);
        assert.deepEqual(screen.result.invented, ["s1", "s2", "s3"]);
        seen.real = true;
      } else {
        assert.ok(!screen.result.real && screen.result.author === card.author);
        assert.ok(
          ![
            ...screen.result.exists,
            ...screen.result.invented,
            ...screen.result.silent,
          ].includes(card.author),
        );
        seen.invented = true;
      }
      if (state.turn > 0) assert.equal(screen.previous!.n, state.turn);
      state = apply(reveal, "s0", { type: "next", card: reveal.turn }, T0 + 3);
    }
    assert.deepEqual(seen, { real: true, invented: true });
  });
});

describe("¿A poco existe?: partidas completas", () => {
  it("any table, any plays: the game always ends and every view can be drawn", () => {
    for (let round = 0; round < 40; round += 1) {
      const random = seededRandom(`fuzz-${round}`);
      const count = 3 + Math.floor(random() * 6);
      let state = start(seatsOf(count), `fuzz-${round}`, CONTENT);
      let now = T0;
      let steps = 0;
      while (!isOver(state)) {
        steps += 1;
        assert.ok(steps < 5_000, "la partida no termina");
        now += Math.floor(random() * 4_000);
        const seat = state.seats[Math.floor(random() * count)]!;
        const roll = random();
        const action: ApeAction =
          state.phase === "rules"
            ? { type: "begin" }
            : state.phase === "write"
              ? {
                  type: "invent",
                  title: roll < 0.2 ? "" : `T${steps}`,
                  plot: `P${steps}`,
                }
              : state.phase === "vote"
                ? roll < 0.15
                  ? { type: "bluff", card: state.turn }
                  : {
                      type: "vote",
                      card: state.turn,
                      vote: roll < 0.6 ? "exists" : "invented",
                    }
                : roll < 0.5
                  ? { type: "next", card: state.turn }
                  : { type: "finish" };
        state =
          roll < 0.3 ? advance(state, now) : apply(state, seat.id, action, now);
        state = json(state);
        assert.equal(view(state, { kind: "screen" }).phase, state.phase);
        for (const each of state.seats)
          assert.equal(
            view(state, { kind: "seat", seatId: each.id })!.phase,
            state.phase,
          );
      }
      const table = scoresOf(state);
      const believed = state.deck.reduce(
        (sum, card) =>
          sum +
          (card.kind === "invented"
            ? Object.values(card.votes).filter((vote) => vote === "exists")
                .length
            : 0),
        0,
      );
      assert.equal(
        table.reduce((sum, row) => sum + row.fooled, 0),
        believed,
      );
      for (const card of state.deck)
        assert.ok(
          authorOf(card) === null || card.votes[authorOf(card)!] === undefined,
        );
    }
  });
});
