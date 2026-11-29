/**
 * Para ti's memory of the mazo (FIL-I64-6), pure. Which cards were dealt, which were centred and
 * passed, and «Hoy no». Lens format: `para-ti:<antojo>` or `para-ti:<antojo>:<vein>`.
 */

/** «Hoy no»: hidden this long, no taste effect. */
export const NOT_TODAY_DAYS = 14;
/** A card centred for a while and passed without an action stays away this long in that antojo. */
export const PASSED_DAYS = 21;
/** A centred card counts as seen after this long. */
export const PASSED_MIN_MS = 1000;
/** Three passes on one vein within a week lower that vein until the next portrait. */
export const DAMP_PASSES = 3;
export const DAMP_WINDOW_DAYS = 7;
export const DAMP_FACTOR = 0.8;
/** One write per scroll pause, at most this many events. */
export const MEMORY_BATCH_MAX = 40;
/** «No me interesa» waits this long for a why before it falls back to today's dismissal. */
export const WHY_WAIT_MS = 6000;

const DAY_MS = 24 * 60 * 60 * 1000;

export const paraTiLens = (antojo: string, vein?: string | null) => `para-ti:${antojo}${vein ? `:${vein}` : ""}`;

export const parseParaTiLens = (lens: string | null | undefined): { antojo: string | null; vein: string | null } => {
  if (!lens || !lens.startsWith("para-ti")) return { antojo: null, vein: null };
  const [, antojo = null, vein = null] = lens.split(":");
  return { antojo, vein };
};

export type MemoryEvent = { catalogId: string; kind: "not_today" | "passed"; lens: string | null; createdAt: Date };

/** Catalog ids this antojo must not deal today: «Hoy no» (anywhere) and recent passes in this antojo. */
export const memoryExclusions = (events: readonly MemoryEvent[], antojo: string | null, now: Date) => {
  const out = new Set<string>();
  for (const event of events) {
    const age = now.getTime() - event.createdAt.getTime();
    if (event.kind === "not_today" && age < NOT_TODAY_DAYS * DAY_MS) out.add(event.catalogId);
    if (event.kind === "passed" && age < PASSED_DAYS * DAY_MS && antojo && parseParaTiLens(event.lens).antojo === antojo) {
      out.add(event.catalogId);
    }
  }
  return out;
};

/** Veins passed DAMP_PASSES times within DAMP_WINDOW_DAYS, counting only passes after the last portrait. */
export const dampedVeins = (events: readonly MemoryEvent[], now: Date, portraitAt: Date | null) => {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.kind !== "passed") continue;
    if (now.getTime() - event.createdAt.getTime() > DAMP_WINDOW_DAYS * DAY_MS) continue;
    if (portraitAt && event.createdAt.getTime() < portraitAt.getTime()) continue;
    const { vein } = parseParaTiLens(event.lens);
    if (vein) counts.set(vein, (counts.get(vein) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n >= DAMP_PASSES).map(([vein]) => vein));
};
