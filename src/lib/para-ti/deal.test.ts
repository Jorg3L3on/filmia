import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_JOB, runBatchJob } from "@/lib/gusto/batch-job";
import { dealDue, dealFresh, EXPLORE_EVERY, orderWithDeal, readDealAnswer, reasonPasses, type Fact } from "./deal";

/** FIL-I64-5 · Claude's order and reasons, checked before they are shown. */

const facts: Fact[] = [
  { name: "Aterriza como puedas", signal: "calificaste" },
  { name: "Toy Story", signal: "te gustó" },
  { name: "Clue", signal: "guardaste" },
];

describe("the fact check (FIL-I64-5)", () => {
  it("lets through a reason that cites library titles with the right verb", () => {
    assert.ok(reasonPasses("Si «Aterriza como puedas» te hizo llorar de risa, esta es del mismo tipo.", facts));
    assert.ok(reasonPasses("Le diste 5★ a «Aterriza como puedas»: el mismo humor absurdo.", facts));
    assert.ok(reasonPasses("Como «Toy Story», que te gustó: ternura con chistes para adultos.", facts));
    assert.ok(reasonPasses("Comedia de enredos con un elenco enorme.", facts));
  });

  it("refuses a title not in the facts, stars for a game answer, «guardaste» for a watch, and long text", () => {
    assert.equal(reasonPasses("Porque te encantó «Superbad».", facts), false);
    assert.equal(reasonPasses("Le diste 5★ a «Toy Story».", facts), false);
    assert.equal(reasonPasses("Calificaste alto Toy Story y esta se le parece.", facts), false, "unquoted mention still checked");
    assert.equal(reasonPasses("Guardaste «Aterriza como puedas»: ahora esta.", facts), false);
    assert.equal(reasonPasses("x".repeat(111), facts), false);
  });

  it("drops ids it was not sent, replaces failing reasons, and completes the order by score", () => {
    const sent = ["a", "b", "c", "d"];
    const read = readDealAnswer(
      {
        cards: [
          { id: "c2", reason: "Le diste 5★ a «Toy Story»." },
          { id: "c9", reason: "Inventada." },
          { id: "c0", reason: "Del mismo humor que «Aterriza como puedas», que calificaste." },
          { id: "c0", reason: "Repetida." },
        ],
      },
      sent,
      ["d", "a", "b", "c"],
      facts,
    );
    assert.ok(read);
    assert.deepEqual(read.cards.map((card) => card.catalogId), ["c", "a", "d", "b"]);
    assert.equal(read.cards[0]!.reason, null, "the scorer's reason shows instead");
    assert.ok(read.cards[1]!.reason);
    assert.equal(read.unknownIds, 2);
    assert.equal(readDealAnswer("no", sent, sent, facts), null);
  });
});

describe("dealing a stored order (FIL-I64-5)", () => {
  it("applies today's filters to a stored order without a new call: hidden ids drop, the rest follow by score", () => {
    const deal = ["x", "y", "z"].map((catalogId) => ({ catalogId, reason: null }));
    // «y» does not pass today's filters, so the scorer's list does not hold it.
    assert.deepEqual(orderWithDeal(["a", "z", "x", "b"], deal, new Set()), ["x", "z", "a", "b"]);
  });

  it("takes about one card in six from «Quieres explorar», spread evenly", () => {
    const byScore = Array.from({ length: 30 }, (_, index) => `t${index}`);
    const explore = new Set(["t25", "t26", "t27", "t28", "t29"]);
    const out = orderWithDeal(byScore, [], explore);
    assert.equal(out.length, 30);
    assert.equal(new Set(out).size, 30);
    const positions = out.map((id, index) => (explore.has(id) ? index + 1 : 0)).filter(Boolean);
    assert.deepEqual(positions, [EXPLORE_EVERY, EXPLORE_EVERY * 2, EXPLORE_EVERY * 3, EXPLORE_EVERY * 4, EXPLORE_EVERY * 5]);
  });

  it("knows when a deal is due or stale", () => {
    const now = new Date("2026-11-29T16:00:00Z");
    const day = 24 * 60 * 60 * 1000;
    assert.ok(dealDue(null, null, 0, now));
    const deal = { fetchedAt: new Date(now.getTime() - day), portraitAt: new Date(now.getTime() - 3 * day) };
    assert.equal(dealDue(deal, deal.portraitAt, 3, now), false);
    assert.ok(dealDue(deal, new Date(now.getTime() - 1000), 3, now), "a newer portrait");
    assert.ok(dealDue(deal, deal.portraitAt, 25, now), "20+ new candidates");
    assert.ok(dealDue({ ...deal, fetchedAt: new Date(now.getTime() - 8 * day) }, deal.portraitAt, 0, now), "a week old");
    assert.equal(dealFresh({ ...deal, fetchedAt: new Date(now.getTime() - 8 * day) }, now), false);
  });

  it("with the switch off nothing is asked for a deal", async () => {
    let asked = 0;
    const summary = await runBatchJob<string, unknown>({
      name: "deals",
      now: new Date(),
      gate: async () => ({ state: "off" }),
      readState: async () => EMPTY_JOB,
      writeState: async () => {},
      batchStatus: async () => "ended",
      batchResults: async () => [],
      collect: async () => 0,
      due: async () => {
        asked += 1;
        return ["u|reir"];
      },
      request: (key) => ({ key, params: {} }),
      submit: async () => "b",
      countCalls: async () => {},
      pauseAi: async () => {},
      classify: () => null,
    });
    assert.equal(summary.state, "off");
    assert.equal(asked, 0);
  });
});
