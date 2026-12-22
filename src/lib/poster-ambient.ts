/** Sample a soft ambient RGB from poster pixels (Qué ver room glow). */

export type AmbientRgb = {
  r: number;
  g: number;
  b: number;
};

/** Dark warm neutral when sampling fails or the poster has no legible colour: never a blue. */
export const AMBIENT_FALLBACK_RGB: AmbientRgb = { r: 84, g: 70, b: 60 };

/** The indigo older rows were saved with when sampling failed (FIL-I93-1): it is re-sampled on open. */
const LEGACY_FALLBACK = "124 156 255";

export const isLegacyAmbient = (value: string | null | undefined) =>
  value?.trim() === LEGACY_FALLBACK;

export const clampByte = (value: number) =>
  Math.min(255, Math.max(0, Math.round(value)));

export const formatAmbientRgb = (rgb: AmbientRgb) =>
  `${clampByte(rgb.r)} ${clampByte(rgb.g)} ${clampByte(rgb.b)}`;

export const ambientCssVars = (rgb: AmbientRgb): Record<string, string> => ({
  "--que-ver-glow": formatAmbientRgb(rgb),
});

/** `"122 146 172"` → rgb, or null when malformed. */
export const parseAmbientRgb = (value: string | null | undefined): AmbientRgb | null => {
  if (!value) {
    return null;
  }
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  const [r, g, b] = parts as [number, number, number];
  return { r, g, b };
};

export const isAmbientFallback = (rgb: AmbientRgb) =>
  rgb.r === AMBIENT_FALLBACK_RGB.r &&
  rgb.g === AMBIENT_FALLBACK_RGB.g &&
  rgb.b === AMBIENT_FALLBACK_RGB.b;

type SampleOptions = {
  minLuma?: number;
  maxLuma?: number;
  minSat?: number;
};

const averageQualifying = (
  pixels: Uint8ClampedArray | Uint8Array,
  opts: SampleOptions,
): AmbientRgb | null => {
  const minLuma = opts.minLuma ?? 28;
  const maxLuma = opts.maxLuma ?? 230;
  const minSat = opts.minSat ?? 0.14;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    const a = pixels[i + 3] ?? 255;
    if (a < 200) {
      continue;
    }

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = max === 0 ? 0 : (max - min) / max;

    if (luma < minLuma || luma > maxLuma || sat < minSat) {
      continue;
    }

    sumR += r;
    sumG += g;
    sumB += b;
    count += 1;
  }

  if (count === 0) {
    return null;
  }

  return {
    r: clampByte(sumR / count),
    g: clampByte(sumG / count),
    b: clampByte(sumB / count),
  };
};

/**
 * Average saturated mid-tones from ImageData (skip near-black / near-white).
 * Pure helper — used by the client sampler and unit tests.
 * Tries a vivid pass first, then a more permissive chroma pass before fallback.
 */
export const sampleAmbientFromImageData = (
  data: ImageData,
  fallback: AmbientRgb = AMBIENT_FALLBACK_RGB,
): AmbientRgb => sampleAmbientFromRgba(data.data, fallback);

/**
 * Same sampler for raw RGBA buffers (sharp / canvas ImageData).
 * Never prefer dead gray — try harder before indigo.
 */
export const sampleAmbientFromRgba = (
  pixels: Uint8ClampedArray | Uint8Array,
  fallback: AmbientRgb = AMBIENT_FALLBACK_RGB,
): AmbientRgb => {
  const vivid = averageQualifying(pixels, {
    minSat: 0.14,
    minLuma: 28,
    maxLuma: 230,
  });
  if (vivid) {
    return vivid;
  }

  // Second pass: accept softer chroma / wider luma before giving up.
  const soft = averageQualifying(pixels, {
    minSat: 0.06,
    minLuma: 18,
    maxLuma: 245,
  });
  if (soft) {
    return soft;
  }

  // Last resort: any opaque non-near-black average (still better than flat indigo).
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    const a = pixels[i + 3] ?? 255;
    if (a < 200) {
      continue;
    }
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luma < 12 || luma > 250) {
      continue;
    }
    sumR += r;
    sumG += g;
    sumB += b;
    count += 1;
  }

  if (count === 0) {
    return fallback;
  }

  return {
    r: clampByte(sumR / count),
    g: clampByte(sumG / count),
    b: clampByte(sumB / count),
  };
};

/**
 * Boost saturation + luma so --que-ver-glow stays vivid behind the hero.
 * Avoids washed / dead-gray ambient that disappears on dark canvas.
 * Keeps poster hue identity (teal/gold) — only a tiny accent lift.
 */
export const softenAmbientRgb = (rgb: AmbientRgb): AmbientRgb => {
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  const sat = max === 0 ? 0 : (max - min) / max;

  // Near-gray sample → the warm neutral instead of a dead puddle.
  if (sat < 0.08) {
    return { ...AMBIENT_FALLBACK_RGB };
  }

  const luma = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
  const satBoost = 1.55;
  const targetLuma = Math.max(luma * 1.22, 118);
  const mid = (rgb.r + rgb.g + rgb.b) / 3;

  let r = mid + (rgb.r - mid) * satBoost;
  let g = mid + (rgb.g - mid) * satBoost;
  let b = mid + (rgb.b - mid) * satBoost;

  const boostedLuma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (boostedLuma > 1) {
    const scale = targetLuma / boostedLuma;
    r *= scale;
    g *= scale;
    b *= scale;
  }

  return {
    r: clampByte(r),
    g: clampByte(g),
    b: clampByte(b),
  };
};

/* ---- OKLCH helpers (FIL-I93-5) ---- */

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
};

export type Oklch = { l: number; c: number; h: number };

export const rgbToOklch = ({ r, g, b }: AmbientRgb): Oklch => {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
};

export const oklchToRgb = ({ l: L, c, h }: Oklch): AmbientRgb => {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return {
    r: clampByte(fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    g: clampByte(fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    b: clampByte(fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  };
};

/** The warm neutral the ficha falls back to (OKLCH, never a blue). */
const NEUTRAL_HUE = 55;

/** Hue band where colour turns muddy (olive / yellow-green / dirty brown). */
const isMuddyHue = (h: number) => h >= 70 && h <= 140;

/**
 * The ficha's ambient (FIL-I93-5), tuned the way Apple Music / TV do it: the poster's hue as
 * a quiet glow, lightness L .18-.28 and chroma <= .08 in OKLCH, muddy hues (olive, yellow-green)
 * pulled towards the warm neutral, grey or unreadable colour giving that neutral, never blue.
 * Three tones: `top` (under the status strip, shared with the sticky bar), `mid`, and `bottom`
 * (almost black), so the page runs as a soft gradient with no steps.
 */
export type FichaPalette = { top: AmbientRgb; mid: AmbientRgb; bottom: AmbientRgb };

export const fichaPalette = (rgb: AmbientRgb | null | undefined): FichaPalette => {
  const src = rgb ? rgbToOklch(rgb) : null;
  let hue = NEUTRAL_HUE;
  let chroma = 0.014;
  if (src && src.c >= 0.03) {
    hue = src.h;
    chroma = Math.min(0.08, Math.max(0.035, src.c * 0.45));
    if (isMuddyHue(hue)) {
      // Pull the hue towards warm amber and drain most of the colour.
      hue = hue < 105 ? hue - (hue - 62) * 0.6 : hue;
      chroma = Math.min(chroma, 0.03);
    }
  }
  // Blue-violet at low lightness reads as the old indigo: keep it, but quieter.
  if (hue > 255 && hue < 300) {
    chroma = Math.min(chroma, 0.06);
  }
  const tone = (l: number, k: number): AmbientRgb =>
    oklchToRgb({ l, c: chroma * k, h: hue });
  return {
    top: tone(0.26, 1),
    mid: tone(0.2, 0.8),
    bottom: tone(0.135, 0.35),
  };
};

/** CSS custom properties the ficha reads («r g b» each). */
export const fichaPaletteVars = (rgb: AmbientRgb | null | undefined): Record<string, string> => {
  const palette = fichaPalette(rgb);
  return {
    "--ficha-tint": formatAmbientRgb(palette.top),
    "--ficha-tint-mid": formatAmbientRgb(palette.mid),
    "--ficha-tint-low": formatAmbientRgb(palette.bottom),
  };
};

/** Normalize a TMDB poster path for the ambient API (leading slash, no host). */
export const normalizePosterAmbientPath = (
  posterPath: string | null | undefined,
): string | null => {
  if (!posterPath) {
    return null;
  }
  const trimmed = posterPath.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const url = new URL(trimmed);
      const host = url.hostname;
      if (host !== "image.tmdb.org" && host !== "media.themoviedb.org") {
        return null;
      }
      const marker = "/t/p/";
      const idx = url.pathname.indexOf(marker);
      if (idx === -1) {
        return null;
      }
      const after = url.pathname.slice(idx + marker.length);
      const slash = after.indexOf("/");
      if (slash === -1) {
        return null;
      }
      const path = after.slice(slash);
      return path.startsWith("/") ? path : `/${path}`;
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith("/posters/")) {
    return trimmed;
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
};
