/**
 * TMDB's es-MX answers fall back to the original script when there is no translation: «ルックバック»,
 * «송강호» (FIL-152). The same request in en-US almost always has a name people here can read.
 */

type Named = { id?: number; title?: string | null; name?: string | null };

const LISTS = ["results", "cast", "crew", "parts"] as const;
const LETTERS = /\p{L}/u;
const LATIN = /\p{Script=Latin}/u;

/** Words, none of them in Latin letters. «1917» and «300» read fine as they are. */
export const isUnreadableName = (name: string | null | undefined) => LETTERS.test(name ?? "") && !LATIN.test(name ?? "");

const unreadable = (item: Named) => isUnreadableName(item.title) || isUnreadableName(item.name);

const listsOf = (payload: object) =>
  LISTS.flatMap((key) => {
    const list = (payload as Record<string, unknown>)[key];
    return Array.isArray(list) ? [[key, list as Named[]] as const] : [];
  });

export const hasUnreadableNames = (payload: object) =>
  unreadable(payload as Named) || listsOf(payload).some(([, list]) => list.some(unreadable));

const readable = <T extends Named>(item: T, english: Named | undefined): T => {
  if (!english || !unreadable(item)) {
    return item;
  }
  const pick = (own: string | null | undefined, other: string | null | undefined) =>
    isUnreadableName(own) && other?.trim() && !isUnreadableName(other) ? other.trim() : own;
  return {
    ...item,
    ...(item.title != null ? { title: pick(item.title, english.title) } : {}),
    ...(item.name != null ? { name: pick(item.name, english.name) } : {}),
  };
};

/** `payload` with the unreadable names taken from the same answer in English, matched by id. Never edits its input. */
export const withReadableNames = <T extends object>(payload: T, english: object): T => {
  const englishLists = new Map(listsOf(english));
  const patched = Object.fromEntries(
    listsOf(payload).map(([key, list]) => {
      const byId = new Map((englishLists.get(key) ?? []).map((item) => [item.id, item]));
      return [key, list.map((item) => readable(item, byId.get(item.id)))];
    }),
  );
  return { ...readable(payload as Named, english as Named), ...patched } as T;
};
