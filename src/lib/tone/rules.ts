/**
 * The free tone reader (FIL-I62-1): how a title feels, 0–100 per mood, from what TMDB already
 * gives every title — its genres in order (the first one leads) and its keywords, which include
 * mood words such as «hilarious», «amused», «cheerful» or «suspenseful». It runs at read time, so
 * it is never stale and costs nothing; Claude's reading (`CatalogTone`, source «ai») replaces it
 * when there is one. A mood is a tone, not a genre: Succession has Comedy among its genres but
 * Drama leads and no keyword says it is funny, so it scores low on laugh.
 */

export const TONE_AXES = ["laugh", "cry", "fear", "adrenaline", "think"] as const;
export type ToneAxis = (typeof TONE_AXES)[number];

export const LAUGH_KINDS = ["absurda", "ingeniosa", "tierna", "negra", "satira", "familiar"] as const;
export type LaughKind = (typeof LAUGH_KINDS)[number];

export type ToneProfile = Record<ToneAxis, number> & {
  laughKind: LaughKind | null;
  source: "ai" | "rules";
};

export type ToneInput = {
  genres: readonly { id: number; name?: string }[];
  keywords: readonly { id?: number; name: string }[];
};

// TMDB genre ids (movies and TV share some).
const G = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  fantasy: 14,
  history: 36,
  horror: 27,
  music: 10402,
  mystery: 9648,
  romance: 10749,
  scifi: 878,
  thriller: 53,
  war: 10752,
  tvAction: 10759,
  tvKids: 10762,
  tvScifi: 10765,
  tvWar: 10768,
} as const;

/** Genres that may come before Comedy without making it serious («Animación, Comedia, Familia»). */
const LIGHT_LEADS = new Set<number>([G.animation, G.family, G.tvKids, G.music, G.romance, G.fantasy]);
/** Action-comedies (Hombres de negro, Una pareja explosiva) are funny: these leads only soften it. */
const ACTION_LEADS = new Set<number>([G.action, G.adventure, G.scifi, G.tvAction, G.tvScifi]);
/** When one of these leads, or follows Comedy, the comedy is a seasoning: Succession, Parasite. */
const SERIOUS = new Set<number>([G.drama, G.crime, G.thriller, G.war, G.tvWar, G.history, G.horror, G.mystery]);

const kw = (names: string[]) => new Set(names);

const LAUGH_PLUS = kw([
  "hilarious", "amused", "cheerful", "joyful", "lighthearted", "playful", "enthusiastic", "silly", "goofy",
  "sitcom", "slapstick comedy", "slapstick", "parody", "spoof", "absurd", "absurdism", "absurd humor",
  "romcom", "romantic comedy", "workplace comedy", "buddy comedy", "screwball comedy", "mockumentary",
  "stand-up comedy", "comedy of errors", "farce", "feel-good", "witty", "comedic", "funny", "sketch comedy",
  "teen comedy", "gross-out comedy", "cringe comedy", "improvisation", "satire", "political satire",
]);
const LAUGH_MINUS = kw([
  "dark comedy", "black comedy", "tragicomedy", "tragic", "tragedy", "grief", "suspenseful", "tense",
  "sad", "melancholy", "depressing", "harsh", "serial killer", "murder", "drug cartel", "drug trafficking",
  "war crimes", "genocide", "abuse", "torture", "suicide", "terminal illness", "violence", "brutality",
  "dramatic", "intense", "disturbing", "bleak",
]);
const CRY_PLUS = kw([
  "sad", "tragic", "tragedy", "grief", "loss of loved one", "death of a child", "death of mother",
  "death of father", "terminal illness", "cancer", "tearjerker", "heartbreaking", "melancholy",
  "bittersweet", "emotional", "moving", "touching", "first love", "unrequited love", "dying",
]);
const FEAR_PLUS = kw([
  "frightened", "horrified", "scary", "haunted house", "haunting", "ghost", "demon", "possession",
  "demonic possession", "slasher", "supernatural horror", "zombie", "creature", "gore", "disturbing",
  "psychological horror", "folk horror", "body horror", "exorcism", "paranormal", "occult", "witch",
]);
const ADRENALINE_PLUS = kw([
  "intense", "suspenseful", "chase", "car chase", "heist", "martial arts", "explosion", "shootout",
  "fight", "action hero", "assassin", "survival", "race against time", "hostage", "one man army",
]);
const THINK_PLUS = kw([
  "philosophy", "philosophical", "thoughtful", "thought-provoking", "existentialism", "dystopia",
  "mind-bending", "social commentary", "artificial intelligence", "time travel", "introspective",
  "complex", "moral dilemma", "identity", "consciousness", "political", "reflective", "biography",
]);
const PLAYFUL = kw(["parody", "spoof", "slapstick comedy", "slapstick", "sitcom", "hilarious", "silly", "goofy"]);

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

/** +per each matching keyword, up to cap (negative per/cap subtract). */
const keywordShift = (names: ReadonlySet<string>, list: ReadonlySet<string>, per: number, cap: number) => {
  let hits = 0;
  for (const name of names) if (list.has(name)) hits += 1;
  const shift = hits * per;
  return per >= 0 ? Math.min(shift, cap) : Math.max(shift, cap);
};

/** Where a genre sits: 0 leads, -1 absent. */
const position = (ids: readonly number[], ...genres: number[]) => {
  const found = ids.findIndex((id) => genres.includes(id));
  return found;
};

/** Leads (first) → lead, present elsewhere → present, absent → absent. */
const byPosition = (ids: readonly number[], genres: number[], lead: number, present: number, absent: number) => {
  const at = position(ids, ...genres);
  return at === 0 ? lead : at > 0 ? present : absent;
};

const laughScore = (ids: readonly number[], names: ReadonlySet<string>) => {
  const at = ids.indexOf(G.comedy);
  const before = ids.slice(0, Math.max(at, 0));
  const seriousAfter = at >= 0 && ids.slice(at + 1, at + 3).some((id) => SERIOUS.has(id));
  let base: number;
  if (at === -1) base = 5;
  else if (before.some((id) => SERIOUS.has(id))) base = 25; // Drama, Crime, Thriller… lead: comedy is a seasoning.
  else if (at === 0) base = seriousAfter ? 50 : 70;
  else if (before.every((id) => LIGHT_LEADS.has(id))) base = seriousAfter ? 50 : 65;
  else if (before.every((id) => LIGHT_LEADS.has(id) || ACTION_LEADS.has(id))) base = seriousAfter ? 40 : 55;
  else base = 35;
  const dark = names.has("dark comedy") || names.has("black comedy") ? -10 : 0;
  return clamp(base + dark + keywordShift(names, LAUGH_PLUS, 12, 30) + keywordShift(names, LAUGH_MINUS, -12, -40));
};

const laughKindOf = (ids: readonly number[], names: ReadonlySet<string>, laugh: number): LaughKind | null => {
  if (laugh < 40) return null;
  if (names.has("dark comedy") || names.has("black comedy")) return "negra";
  if (names.has("satire") || names.has("political satire")) return "satira";
  if (ids.includes(G.family) || ids.includes(G.tvKids) || (ids[0] === G.animation && !names.has("adult animation"))) {
    return "familiar";
  }
  if (names.has("romcom") || names.has("romantic comedy") || ids.includes(G.romance)) return "tierna";
  if (names.has("absurd") || names.has("absurdism") || names.has("parody") || names.has("spoof") || names.has("slapstick comedy")) {
    return "absurda";
  }
  return "ingeniosa";
};

/** The free reader's tone profile of one title. Pure: same input, same output. */
export const scoreToneRules = (input: ToneInput): ToneProfile => {
  const ids = input.genres.map((genre) => genre.id);
  const names = new Set(input.keywords.map((keyword) => keyword.name.trim().toLowerCase()));
  const laugh = laughScore(ids, names);
  const playful = keywordShift(names, PLAYFUL, -10, -30);
  const cry = clamp(
    byPosition(ids, [G.drama], 50, 30, 8) +
      (ids[0] === G.romance ? 10 : 0) +
      keywordShift(names, CRY_PLUS, 10, 35) +
      playful +
      (ids[0] === G.comedy ? -15 : 0),
  );
  const fear = clamp(
    byPosition(ids, [G.horror], 80, 60, 0) +
      (position(ids, G.horror) === -1 ? byPosition(ids, [G.thriller, G.mystery], 30, 15, 5) : 0) +
      keywordShift(names, FEAR_PLUS, 10, 30) +
      playful +
      (ids[0] === G.comedy ? -25 : 0),
  );
  const adrenaline = clamp(
    byPosition(ids, [G.action, G.tvAction], 70, 45, 0) +
      (position(ids, G.action, G.tvAction) === -1 ? byPosition(ids, [G.thriller, G.adventure, G.war, G.tvWar], 45, 25, 5) : 0) +
      keywordShift(names, ADRENALINE_PLUS, 8, 30) +
      (ids[0] === G.comedy ? -15 : 0),
  );
  const think = clamp(
    byPosition(ids, [G.documentary, G.drama, G.scifi, G.tvScifi, G.mystery, G.history], 45, 25, 5) +
      keywordShift(names, THINK_PLUS, 10, 40) +
      playful,
  );
  return { laugh, cry, fear, adrenaline, think, laughKind: laughKindOf(ids, names, laugh), source: "rules" };
};

/** A stable fingerprint of what the readers see, so a changed title is read again. */
export const toneInputHash = (input: ToneInput) => {
  const text = `${input.genres.map((genre) => genre.id).join(",")}|${input.keywords
    .map((keyword) => keyword.name.trim().toLowerCase())
    .sort()
    .join(",")}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
};

/** A title counts as delivering a mood at or above this score (the «Tu gusto» portrait reads it). */
export const TONE_BAR: Record<ToneAxis, number> = {
  laugh: 50,
  cry: 45,
  fear: 50,
  adrenaline: 45,
  think: 45,
};
