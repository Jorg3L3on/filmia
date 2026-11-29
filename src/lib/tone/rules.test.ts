import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TONE_BAR } from "./antojo-tone";
import { scoreToneRules, toneInputHash } from "./rules";

const g = (...ids: number[]) => ids.map((id) => ({ id }));
const k = (...names: string[]) => names.map((name) => ({ name }));
const bar = TONE_BAR.laugh;

describe("Risómetro free reader (FIL-I62-1)", () => {
  it("keeps dramas and thrillers that merely list Comedy out of Reír", () => {
    const succession = scoreToneRules({
      genres: g(18, 35),
      keywords: k("new york city", "sibling relationship", "media tycoon", "dysfunctional family", "wealth", "baffled", "commanding"),
    });
    const batalla = scoreToneRules({ genres: g(53, 80, 35), keywords: k("rebellion", "resistance", "on the run", "riot") });
    const boogie = scoreToneRules({ genres: g(18, 35), keywords: k("pornography", "drug abuse", "violence", "tragic") });
    const parasite = scoreToneRules({ genres: g(35, 53, 18), keywords: k("dark comedy", "class differences", "suspenseful") });
    for (const tone of [succession, batalla, boogie, parasite]) assert.ok(tone.laugh < bar, `laugh ${tone.laugh}`);
  });

  it("keeps real comedies in, family animation and sitcoms included", () => {
    const villano = scoreToneRules({ genres: g(16, 35, 10751, 878), keywords: k("3d animation", "hilarious") });
    const sitcom = scoreToneRules({ genres: g(35), keywords: k("sitcom", "workplace comedy") });
    const mib = scoreToneRules({ genres: g(28, 12, 35, 878), keywords: k("alien", "secret agent") });
    const superbad = scoreToneRules({ genres: g(35), keywords: k("teen comedy", "high school") });
    for (const tone of [villano, sitcom, mib, superbad]) assert.ok(tone.laugh >= bar, `laugh ${tone.laugh}`);
    assert.equal(villano.laughKind, "familiar");
  });

  it("reads the other moods from what leads", () => {
    assert.ok(scoreToneRules({ genres: g(27, 53), keywords: k("haunted house", "ghost") }).fear >= TONE_BAR.fear);
    assert.ok(scoreToneRules({ genres: g(35, 27), keywords: k("parody", "spoof") }).fear < TONE_BAR.fear);
    assert.ok(scoreToneRules({ genres: g(18, 10749), keywords: k("terminal illness", "grief") }).cry >= TONE_BAR.cry);
    assert.ok(scoreToneRules({ genres: g(28, 53), keywords: k("car chase", "heist") }).adrenaline >= TONE_BAR.adrenaline);
    assert.ok(scoreToneRules({ genres: g(878, 18), keywords: k("artificial intelligence", "philosophical") }).think >= TONE_BAR.think);
  });

  it("is pure and its hash ignores keyword order and case", () => {
    const input = { genres: g(35), keywords: k("Sitcom", "hilarious") };
    assert.deepEqual(scoreToneRules(input), scoreToneRules(input));
    assert.equal(toneInputHash(input), toneInputHash({ genres: g(35), keywords: k("hilarious", "sitcom") }));
    assert.notEqual(toneInputHash(input), toneInputHash({ genres: g(18, 35), keywords: k("hilarious", "sitcom") }));
  });
});
