/**
 * «No es cierto» (FIL-I64-2), pure. Every correction the person makes on «Tu gusto» is kept as
 * `{ section, key, at }`; a corrected line is never shown or written again, by the rules or by
 * Claude (FIL-I64-3 drops anything matching a correction before storing a portrait).
 */

export const GUSTO_SECTIONS = ["tuyo", "explorar", "nunca"] as const;
export type GustoSection = (typeof GUSTO_SECTIONS)[number];

export type Correction = { section: GustoSection; key: string; at: string };

const KEY_PATTERN = /^[a-z0-9:_\-.]{1,80}$/i;

export const parseCorrections = (raw: unknown): Correction[] => {
  if (!Array.isArray(raw)) return [];
  const out: Correction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (!(GUSTO_SECTIONS as readonly unknown[]).includes(record.section)) continue;
    if (typeof record.key !== "string" || !KEY_PATTERN.test(record.key)) continue;
    out.push({
      section: record.section as GustoSection,
      key: record.key,
      at: typeof record.at === "string" ? record.at : new Date(0).toISOString(),
    });
  }
  return out;
};

export const isValidCorrection = (section: unknown, key: unknown): section is GustoSection =>
  (GUSTO_SECTIONS as readonly unknown[]).includes(section) && typeof key === "string" && KEY_PATTERN.test(key);

export const addCorrection = (list: readonly Correction[], section: GustoSection, key: string, now: Date): Correction[] =>
  list.some((item) => item.section === section && item.key === key)
    ? [...list]
    : [...list, { section, key, at: now.toISOString() }];

/** «Deshacer» of «No es cierto»: the line can be shown again. */
export const removeCorrection = (list: readonly Correction[], section: GustoSection, key: string): Correction[] =>
  list.filter((item) => item.section !== section || item.key !== key);

/** A set of `section/key` for fast lookups. */
export const correctedKeys = (list: readonly Correction[]) => new Set(list.map((item) => `${item.section}/${item.key}`));
