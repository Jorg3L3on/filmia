"use server";

import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import { isAdmin } from "@/lib/admin";
import { recordApiCall } from "@/lib/api-usage";
import { findOrCreateCatalog } from "@/lib/catalog";
import { scheduleCatalogEnrichment } from "@/lib/catalog-enrich";
import {
  DRAFT_MESSAGES,
  DRAFT_TEXT_MAX,
  pickDraftMatch,
  runFilmiaListDraft,
  type DraftDeps,
  type DraftOutcome,
} from "@/lib/filmia-lists/draft";
import { filmiaWhere } from "@/lib/filmia-lists/read";
import { getLiveSessionUser } from "@/lib/session";
import { searchTmdbTitles } from "@/lib/tmdb";
import { parseStoredWatchProviders } from "@/lib/watch-providers";
import { getWatchProvidersForTitle } from "@/lib/watch-providers-cache";

const askClaude: DraftDeps["ask"] = async (params) => {
  recordApiCall("anthropic");
  const message = await anthropic().messages.create(
    params as unknown as Parameters<ReturnType<typeof anthropic>["messages"]["create"]>[0],
  );
  if (!("content" in message) || message.stop_reason === "refusal") return null;
  if (message.stop_reason === "max_tokens") console.warn("[filmia-lists draft] cut at max_tokens");
  const block = message.content.find((item) => item.type === "text");
  return block && block.type === "text" ? block.text : null;
};

/** TMDB finds the title, the shared catalog row is made if missing, and Mexico's availability is read. */
const matchTitle: DraftDeps["match"] = async (proposal) => {
  const queries = [...new Set([proposal.originalTitle, proposal.title])];
  for (const query of queries) {
    const hits = (await searchTmdbTitles(query, proposal.kind, "es-MX").catch(() => [])).map((hit) => ({
      tmdbId: hit.tmdbId,
      kind: hit.kind,
      name: hit.enName,
      originalName: hit.originalName,
      year: hit.year,
      posterPath: hit.posterPath,
      popularity: hit.popularity,
    }));
    const found = pickDraftMatch(hits, proposal);
    if (!found) continue;
    const { hit, exact } = found;
    const { row, created } = await findOrCreateCatalog({ tmdbId: hit.tmdbId, kind: hit.kind, name: hit.name, originalName: hit.originalName, year: hit.year, posterPath: hit.posterPath });
    if (created) scheduleCatalogEnrichment(row);
    const providers = await getWatchProvidersForTitle({
      catalogId: row.id,
      tmdbId: row.tmdbId,
      kind: row.kind,
      watchProvidersMx: row.watchProvidersMx,
      watchProvidersFetchedAt: row.watchProvidersFetchedAt,
    }).catch(() => ({ data: parseStoredWatchProviders(row.watchProvidersMx) }));
    return {
      catalogId: row.id,
      name: row.name,
      year: row.year ?? null,
      kind: row.kind,
      posterPath: row.posterPath ?? null,
      exact,
      where: filmiaWhere(providers.data, [])?.label ?? null,
    };
  }
  return null;
};

/**
 * /admin/listas-filmia (FIL-I82-5): «Pedir borrador». Claude reads the pasted source and names its
 * titles; each is crossed with the catalog and Mexico. Admin only, and only with the AI switch on.
 * Nothing is saved here: the titles land in the editor, doubtful ones «por confirmar».
 */
export const requestFilmiaListDraftAction = async (text: string): Promise<DraftOutcome> => {
  if (!isAdmin(await getLiveSessionUser())) return { ok: false, reason: "off", message: DRAFT_MESSAGES.off };
  const source = typeof text === "string" ? text.slice(0, DRAFT_TEXT_MAX) : "";
  try {
    const outcome = await runFilmiaListDraft(source, await readAiGate(), { ask: askClaude, match: matchTitle });
    if (outcome.ok) console.info("[filmia-lists draft]", JSON.stringify({ found: outcome.titles.length, pending: outcome.titles.filter((title) => title.pending).length, notFound: outcome.notFound.length }));
    return outcome;
  } catch (error) {
    const stop = classifyAnthropicError(error);
    if (stop) await pauseAi(stop.reason);
    console.error("[filmia-lists draft]", error instanceof Error ? error.message.slice(0, 200) : error);
    return { ok: false, reason: "failed", message: DRAFT_MESSAGES.failed };
  }
};
