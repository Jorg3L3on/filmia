import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AMBIENT_FALLBACK_RGB,
  clampByte,
  formatAmbientRgb,
  isLegacyAmbient,
  normalizePosterAmbientPath,
  parseAmbientRgb,
  sampleAmbientFromImageData,
  fichaPalette,
  fichaPaletteVars,
  oklchToRgb,
  rgbToOklch,
  softenAmbientRgb,
} from "./poster-ambient";

const makeImageData = (pixels: Array<[number, number, number, number]>) => {
  const data = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((pixel, index) => {
    data.set(pixel, index * 4);
  });
  return { data, width: pixels.length, height: 1 } as ImageData;
};

describe("poster ambient", () => {
  it("formats and clamps rgb channels", () => {
    assert.equal(formatAmbientRgb({ r: -4, g: 300, b: 12.4 }), "0 255 12");
    assert.equal(clampByte(12.6), 13);
  });

  it("falls back when pixels are empty or too dark/bright", () => {
    const empty = makeImageData([]);
    assert.deepEqual(sampleAmbientFromImageData(empty), AMBIENT_FALLBACK_RGB);

    const blacks = makeImageData([
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [10, 10, 10, 100],
    ]);
    assert.deepEqual(sampleAmbientFromImageData(blacks), AMBIENT_FALLBACK_RGB);
  });

  it("skips dead gray mid-tones on vivid pass then averages soft gray last-resort", () => {
    const grays = makeImageData([
      [118, 121, 120, 255],
      [130, 128, 129, 255],
      [110, 112, 111, 255],
    ]);
    const rgb = sampleAmbientFromImageData(grays);
    // Last-resort average of near-gray is OK; softenAmbientRgb maps to indigo.
    assert.ok(rgb.r >= 100 && rgb.r <= 140);
    assert.ok(rgb.g >= 100 && rgb.g <= 140);
    assert.ok(rgb.b >= 100 && rgb.b <= 140);
    assert.deepEqual(softenAmbientRgb(rgb), AMBIENT_FALLBACK_RGB);
  });

  it("averages saturated mid-tones", () => {
    const sample = makeImageData([
      [40, 80, 180, 255],
      [50, 90, 190, 255],
      [0, 0, 0, 255],
    ]);
    const rgb = sampleAmbientFromImageData(sample);
    assert.equal(rgb.r, 45);
    assert.equal(rgb.g, 85);
    assert.equal(rgb.b, 185);
  });

  it("boosts saturation/luma without leaving the byte range", () => {
    const soft = softenAmbientRgb({ r: 200, g: 40, b: 40 });
    assert.ok(soft.r >= 200 && soft.r <= 255);
    assert.ok(soft.g >= 0 && soft.g <= 80);
    assert.ok(soft.b >= 0 && soft.b <= 80);
    const beforeSat = (200 - 40) / 200;
    const afterSat =
      (Math.max(soft.r, soft.g, soft.b) - Math.min(soft.r, soft.g, soft.b)) /
      Math.max(soft.r, soft.g, soft.b);
    assert.ok(afterSat >= beforeSat * 0.9);
  });

  it("maps near-gray samples to cinematic fallback", () => {
    const soft = softenAmbientRgb({ r: 118, g: 121, b: 120 });
    assert.deepEqual(soft, AMBIENT_FALLBACK_RGB);
  });

  it("keeps teal identity for Interstellar-like samples", () => {
    const soft = softenAmbientRgb({ r: 40, g: 140, b: 160 });
    assert.ok(soft.g > soft.r, "teal should stay green-forward");
    assert.ok(soft.b > soft.r, "teal should stay blue-forward");
    assert.notDeepEqual(soft, AMBIENT_FALLBACK_RGB);
  });

  it("normalizes poster ambient paths", () => {
    assert.equal(normalizePosterAmbientPath("/abc.jpg"), "/abc.jpg");
    assert.equal(normalizePosterAmbientPath("abc.jpg"), "/abc.jpg");
    assert.equal(
      normalizePosterAmbientPath("https://image.tmdb.org/t/p/w185/abc.jpg"),
      "/abc.jpg",
    );
    assert.equal(normalizePosterAmbientPath("/posters/x.png"), "/posters/x.png");
    assert.equal(normalizePosterAmbientPath(null), null);
  });
});

describe("ambient rgb", () => {
  it("parses the r g b triple and rejects junk", () => {
    assert.deepEqual(parseAmbientRgb("122 146 172"), { r: 122, g: 146, b: 172 });
    assert.equal(parseAmbientRgb("122 146"), null);
    assert.equal(parseAmbientRgb("red"), null);
    assert.equal(parseAmbientRgb(null), null);
  });
});

describe("ambient fallback (FIL-I93-1)", () => {
  it("is a dark warm neutral, never blue", () => {
    const { r, g, b } = AMBIENT_FALLBACK_RGB;
    assert.ok(r >= b, "warm: red at least as strong as blue");
    assert.ok(r < 130 && g < 130 && b < 130, "dark");
  });

  it("a poster without legible colour gives that neutral", () => {
    const grays = makeImageData([
      [118, 121, 120, 255],
      [130, 128, 129, 255],
    ]);
    const soft = softenAmbientRgb(sampleAmbientFromImageData(grays));
    assert.deepEqual(soft, AMBIENT_FALLBACK_RGB);
    assert.deepEqual(sampleAmbientFromImageData(makeImageData([])), AMBIENT_FALLBACK_RGB);
  });

  it("an orange poster stays orange: no blue lift", () => {
    const soft = softenAmbientRgb({ r: 180, g: 90, b: 40 });
    assert.ok(soft.r > soft.g && soft.g > soft.b);
    assert.ok(soft.b <= 60);
  });

  it("knows the old indigo reserve so it is sampled again", () => {
    assert.equal(isLegacyAmbient("124 156 255"), true);
    assert.equal(isLegacyAmbient("180 90 40"), false);
    assert.equal(isLegacyAmbient(null), false);
  });
});

describe("ficha palette (FIL-I93-5)", () => {
  const ok = (c: { r: number; g: number; b: number }) => rgbToOklch(c);

  it("keeps each tone dark with moderate chroma", () => {
    for (const rgb of [
      { r: 255, g: 74, b: 15 },
      { r: 40, g: 110, b: 190 },
      { r: 230, g: 200, b: 30 },
      { r: 20, g: 220, b: 80 },
      { r: 200, g: 40, b: 200 },
    ]) {
      const p = fichaPalette(rgb);
      assert.ok(ok(p.top).l <= 0.3 && ok(p.top).l >= 0.17, "top lightness");
      assert.ok(ok(p.top).c <= 0.09, "top chroma");
      assert.ok(ok(p.mid).l < ok(p.top).l, "mid darker than top");
      assert.ok(ok(p.bottom).l < ok(p.mid).l && ok(p.bottom).l <= 0.16, "bottom nearly black");
    }
  });

  it("keeps the poster hue: orange stays orange, blue stays blue", () => {
    const o = fichaPalette({ r: 255, g: 74, b: 15 }).top;
    assert.ok(o.r > o.g && o.g > o.b);
    const b = fichaPalette({ r: 40, g: 110, b: 190 }).top;
    assert.ok(b.b > b.r);
  });

  it("mutes olive and muddy yellow-green", () => {
    const olive = ok(fichaPalette({ r: 140, g: 140, b: 40 }).top);
    assert.ok(olive.c <= 0.032, `olive chroma ${olive.c}`);
  });

  it("grey, missing or unreadable colour gives the warm neutral, never blue", () => {
    for (const rgb of [{ r: 120, g: 121, b: 120 }, null, undefined]) {
      const t = fichaPalette(rgb).top;
      assert.ok(t.r >= t.b, "warm");
      assert.ok(ok(t).c <= 0.03, "quiet");
    }
  });

  it("round-trips OKLCH", () => {
    const back = oklchToRgb(rgbToOklch({ r: 200, g: 100, b: 50 }));
    assert.deepEqual(back, { r: 200, g: 100, b: 50 });
  });

  it("exposes css vars", () => {
    const vars = fichaPaletteVars({ r: 255, g: 74, b: 15 });
    assert.match(vars["--ficha-tint"]!, /^\d+ \d+ \d+$/);
    assert.ok(vars["--ficha-tint-mid"] && vars["--ficha-tint-low"]);
  });
});
