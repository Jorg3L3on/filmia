/**
 * Mexican title first, original title second (FIL-I48-3). `name` is the
 * Mexican-facing title Catalog stores (FIL-I48-1); `originalName` is TMDB's
 * original. A card shows the original only when it reads differently.
 */

const normalized = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("es-MX");

/** Same words, ignoring case and spacing: «Amélie» and «amélie » are one title. */
export const sameTitle = (left: string, right: string) => normalized(left) === normalized(right);

/** The original title to show under `name`, or null when there is none or it reads the same. */
export const originalTitleToShow = (name: string, originalName: string | null | undefined): string | null => {
  const original = originalName?.trim();
  if (!original || sameTitle(original, name)) {
    return null;
  }
  return original;
};

/**
 * The name a screen reader hears on a card too small for a second line:
 * «Luna nueva (New Moon)», or just the name when the titles match.
 */
export const titleAccessibleName = (name: string, originalName: string | null | undefined): string => {
  const original = originalTitleToShow(name, originalName);
  return original ? `${name} (${original})` : name;
};
