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

/**
 * The ficha's page colour (FIL-I93-3): the poster's hue as a deep, muted cinema tone,
 * lightness about 15 % and saturation at most 42 %, never a button colour. A grey or
 * unreadable sample gives the warm neutral, never a blue.
 */
export const fichaToneRgb = (rgb: AmbientRgb): AmbientRgb => {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const sat = max === 0 ? 0 : delta / max;
  const neutral = { r: 38, g: 31, b: 27 };
  if (sat < 0.08) {
    return neutral;
  }
  let hue: number;
  if (max === r) {
    hue = ((g - b) / delta + 6) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  hue *= 60;
  const lightness = 0.15;
  const saturation = Math.min(0.42, Math.max(0.18, sat * 0.5));
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const [r1, g1, b1] =
    hue < 60 ? [chroma, x, 0] : hue < 120 ? [x, chroma, 0] : hue < 180 ? [0, chroma, x]
    : hue < 240 ? [0, x, chroma] : hue < 300 ? [x, 0, chroma] : [chroma, 0, x];
  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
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
