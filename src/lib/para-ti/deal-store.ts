import { activeSince } from "@/lib/ai/limits";
import { readAiAudience, readJobLimit } from "@/lib/ai/store";
import { and, count, eq, gt, gte, sql } from "drizzle-orm";
import { db, paraTiCandidates, paraTiDeals, users, userTaste } from "@/db";
import { loadAffinityLibrary } from "@/lib/affinity-store";
import { runBatchJob, type BatchRequest } from "@/lib/gusto/batch-job";
import { jobBase, type AiClient } from "@/lib/gusto/jobs-store";
import { parsePortrait, type Portrait } from "@/lib/gusto/portrait";
import { parseJson } from "@/lib/gusto/portrait-request";
import { TONED_ANTOJOS, type TonedAntojo } from "@/lib/para-ti/candidates";
import {
  DEAL_MAX_REQUESTS_PER_RUN,
  DEAL_TOP,
  dealDue,
  dealParams,
  readDealAnswer,
  type DealCandidate,
  type DealParams,
  type Fact,
} from "@/lib/para-ti/deal";
import type { ParaTiCandidate } from "@/lib/para-ti/rank";
import { rankedForDeal } from "@/lib/para-ti/store";
import { PLATFORM_SERVICE_LABEL } from "@/lib/labels";
import { primaryAvailabilityPlatform } from "@/lib/streaming-platforms";

/**
 * The deal job over Postgres (FIL-I64-5): through the master switch, per person × toned antojo,
 * Claude orders the top candidates and writes one reason each; every reason is fact-checked
 * before it is stored. Cron only.
 */

const FACTS_MAX = 250;

/** The library titles a reason may cite, with the verb that fits each. */
export const factsOf = async (userId: string, now: Date): Promise<Fact[]> => {
  const { library } = await loadAffinityLibrary(userId, now);
  const facts: Fact[] = [];
  for (const title of library) {
    if (title.watchedAt == null && title.seriesStatus !== "DROPPED") facts.push({ name: title.name, signal: "guardaste" });
    else if (title.rating != null && !title.ratingImplied && title.rating >= 7) facts.push({ name: title.name, signal: "calificaste" });
    else if (title.rating != null && title.ratingImplied && title.rating >= 7) facts.push({ name: title.name, signal: "te gustó" });
  }
  const order: Record<Fact["signal"], number> = { calificaste: 0, "te gustó": 1, guardaste: 2 };
  return facts.sort((a, b) => order[a.signal] - order[b.signal]).slice(0, FACTS_MAX);
};

const toDealCandidate = (candidate: ParaTiCandidate): DealCandidate => {
  const platform = primaryAvailabilityPlatform(candidate.providers?.flatrate, null, []);
  const director = candidate.people.find((person) => person.role === "director" || person.role === "creator");
  const tone = Object.entries({ risa: candidate.tone.laugh, llanto: candidate.tone.cry, miedo: candidate.tone.fear, adrenalina: candidate.tone.adrenaline, pensar: candidate.tone.think })
    .map(([name, value]) => `${name} ${value}`)
    .join(", ");
  return {
    id: candidate.catalogId,
    name: candidate.name,
    year: candidate.year,
    genres: candidate.genres.map((genre) => genre.name),
    director: director?.name ?? null,
    tone,
    platforms: platform ? [PLATFORM_SERVICE_LABEL[platform]] : [],
    source: candidate.source ?? "pool",
    seed: candidate.seed ?? null,
  };
};

type DealItem = { userId: string; antojo: TonedAntojo };

const dueDeals = async (now: Date, perRun = DEAL_MAX_REQUESTS_PER_RUN): Promise<DealItem[]> => {
  const since = activeSince(await readAiAudience(), now);
  const people = await db
    .select({ id: users.id, portraitAt: userTaste.portraitAt })
    .from(users)
    .innerJoin(userTaste, eq(userTaste.userId, users.id))
    .where(and(since ? gte(users.lastActiveAt, since) : undefined, eq(userTaste.portraitSource, "ai")))
    .orderBy(sql`${users.lastActiveAt} desc nulls last`);
  const items: DealItem[] = [];
  for (const person of people) {
    const deals = await db.select().from(paraTiDeals).where(eq(paraTiDeals.userId, person.id));
    const byAntojo = new Map(deals.map((deal) => [deal.antojo, deal]));
    for (const antojo of TONED_ANTOJOS) {
      const deal = byAntojo.get(antojo);
      // New = first found after the deal (the nightly fill re-stamps `fetchedAt` on what it finds again).
      const [fresh] = deal
        ? await db
            .select({ n: count() })
            .from(paraTiCandidates)
            .where(and(eq(paraTiCandidates.userId, person.id), eq(paraTiCandidates.antojo, antojo), gt(paraTiCandidates.createdAt, deal.fetchedAt)))
        : [{ n: 0 }];
      if (dealDue(deal ? { fetchedAt: deal.fetchedAt, portraitAt: deal.portraitAt } : null, person.portraitAt, fresh?.n ?? 0, now)) {
        items.push({ userId: person.id, antojo });
      }
      if (items.length >= perRun) return items;
    }
  }
  return items;
};

type Prepared = { params: DealParams; sent: string[]; byScore: string[]; facts: Fact[]; portraitAt: Date | null };

export type DealStats = { stored: number; failedReasons: number; unknownIds: number; reasons: number };

export const storeDeal = async (userId: string, antojo: TonedAntojo, cards: unknown, portraitAt: Date | null, now: Date) => {
  await db
    .insert(paraTiDeals)
    .values({ userId, antojo, cards, portraitAt, fetchedAt: now })
    .onConflictDoUpdate({ target: [paraTiDeals.userId, paraTiDeals.antojo], set: { cards, portraitAt, fetchedAt: now } });
};

/** The deal step: collect last night's batch, send the people × antojos that are due. */
export const runDealJob = async (client: AiClient, now = new Date(), sentThisRun?: Set<string>) => {
  const limits = await readJobLimit("deals");
  const prepared = new Map<string, Prepared>();
  const stats: DealStats = { stored: 0, failedReasons: 0, unknownIds: 0, reasons: 0 };
  const summary = await runBatchJob<DealItem, DealParams>({
    ...jobBase(client, "deals", now),
    sentThisRun,
    submit: client.submit as (requests: readonly BatchRequest<DealParams>[]) => Promise<string>,
    due: async () => {
      const items = await dueDeals(now, limits.perRun);
      const ready: DealItem[] = [];
      for (const item of items) {
        const taste = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, item.userId) });
        const portrait: Portrait | null = parsePortrait(taste?.portrait);
        if (!portrait) continue;
        const { ranked } = await rankedForDeal(item.userId, item.antojo, DEAL_TOP, now);
        if (ranked.length === 0) continue;
        const facts = await factsOf(item.userId, now);
        const sent = ranked.map((candidate) => candidate.catalogId);
        prepared.set(`${item.userId}|${item.antojo}`, {
          params: dealParams(portrait, item.antojo, ranked.map(toDealCandidate), facts, limits.maxTokens),
          sent,
          byScore: sent,
          facts,
          portraitAt: taste?.portraitAt ?? null,
        });
        ready.push(item);
      }
      return ready;
    },
    request: (item) => {
      const key = `${item.userId}|${item.antojo}`;
      return { key: `${key}|${JSON.stringify(prepared.get(key)!.sent)}`, params: prepared.get(key)!.params };
    },
    collect: async (answers) => {
      let stored = 0;
      for (const answer of answers) {
        const [userId, antojo, sentJson] = answer.key.split("|") as [string, TonedAntojo, string];
        const sent = JSON.parse(sentJson) as string[];
        const facts = await factsOf(userId, now);
        const read = readDealAnswer(parseJson(answer.text), sent, sent, facts);
        if (!read) continue;
        stats.failedReasons += read.failedReasons;
        stats.unknownIds += read.unknownIds;
        stats.reasons += read.cards.filter((card) => card.reason).length;
        const taste = await db.query.userTaste.findFirst({ where: eq(userTaste.userId, userId), columns: { portraitAt: true } });
        await storeDeal(userId, antojo, read.cards, taste?.portraitAt ?? null, now);
        stored += 1;
      }
      stats.stored += stored;
      return stored;
    },
  });
  return { ...summary, deals: stats };
};
