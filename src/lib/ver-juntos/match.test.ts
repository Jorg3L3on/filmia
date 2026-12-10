import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compatibilityOf, commonPlatform, matchHref, matchedCardIds, roomStateOf, type CardVotes } from "@/lib/ver-juntos/match";

const votes = (rows: Array<[string, boolean | undefined, boolean | undefined]>): CardVotes =>
  new Map(rows.map(([id, host, guest]) => [id, { host, guest }]));

describe("Ver juntos match (FIL-I68-5)", () => {
  it("counts the share of cards where the two agreed", () => {
    const v = votes([["a", true, true], ["b", false, false], ["c", true, false], ["d", false, true]]);
    assert.equal(compatibilityOf(["a", "b", "c", "d"], v), 50);
    assert.equal(compatibilityOf(["a", "b"], v), 100);
  });
  it("has no compatibility until both answered something", () => {
    assert.equal(compatibilityOf(["a"], votes([["a", true, undefined]])), null);
    assert.equal(compatibilityOf([], votes([])), null);
  });
  it("matches only the cards both said yes to, in deck order", () => {
    const v = votes([["a", true, false], ["b", true, true], ["c", true, true], ["d", false, false]]);
    assert.deepEqual(matchedCardIds(["d", "c", "b", "a"], v), ["c", "b"]);
  });
  it("walks the states of the room", () => {
    const base = { joined: true, total: 24 };
    assert.equal(roomStateOf({ joined: false, total: 0, hostVoted: 0, guestVoted: 0 }, "host"), "esperando-invitado");
    assert.equal(roomStateOf({ ...base, hostVoted: 10, guestVoted: 24 }, "host"), "votando");
    assert.equal(roomStateOf({ ...base, hostVoted: 24, guestVoted: 10 }, "host"), "esperando-al-otro");
    assert.equal(roomStateOf({ ...base, hostVoted: 24, guestVoted: 10 }, "guest"), "votando");
    assert.equal(roomStateOf({ ...base, hostVoted: 24, guestVoted: 24 }, "guest"), "resultado");
  });
  it("picks the platform both have, or the title's only one when somebody has no list", () => {
    assert.equal(commonPlatform(["NETFLIX", "PRIME"], ["PRIME", "DISNEY"], ["NETFLIX", "PRIME"]), "PRIME");
    assert.equal(commonPlatform(["NETFLIX"], ["DISNEY"], ["NETFLIX", "DISNEY"]), null);
    assert.equal(commonPlatform(["NETFLIX"], [], ["NETFLIX", "MAX"]), "NETFLIX");
    assert.equal(commonPlatform([], [], ["MAX"]), "MAX");
    assert.equal(commonPlatform(["NETFLIX"], ["NETFLIX"], []), null);
  });
  it("opens the title on the service when its id is known, else the service's search", () => {
    assert.equal(matchHref("NETFLIX", "MOVIE", "Dune", { NETFLIX: "81234567" }), "https://www.netflix.com/title/81234567");
    assert.equal(matchHref("NETFLIX", "MOVIE", "Dune", {}), "https://www.netflix.com/search?q=Dune");
    assert.equal(matchHref("CURIOSITY", "MOVIE", "Dune", null), null);
    assert.equal(matchHref(null, "MOVIE", "Dune", null), null);
  });
});
