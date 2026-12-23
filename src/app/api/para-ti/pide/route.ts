import { NextResponse } from "next/server";
import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import { recordApiCall } from "@/lib/api-usage";
import { dbPideCache, loadLibraryVersion, pideFingerprint, withPideCache } from "@/lib/pide/cache";
import { runPide, type PideDeps, type PideLine } from "@/lib/pide/engine";
import { completePicks, PIDE_HISTORY_MAX, PIDE_SHOWN_MAX, PIDE_TEXT_MAX, type PideKind } from "@/lib/pide/request";
import { saveHoy } from "@/lib/pide/hoy";
import { ensurePideCatalog, livePideDeps, loadPideLibrary, loadPideSets, loadRecentArrivals, runPideFallback } from "@/lib/pide/store";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, checkRateLimit } from "@/lib/rate-limit";
import { postgresRateLimitStore } from "@/lib/rate-limit-store";
import { getLiveSessionUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Claude may write for a while; a retry adds a second call. */
export const maxDuration = 120;

/**
 * FIL-I66-1 · Para ti asks Claude, as a stream. The person's words, their library and what reached
 * their platforms lately go to Claude; each pick is checked on TMDB for Mexico the moment Claude
 * has written it and sent to the page as one NDJSON line, so the first one shows in seconds. With
 * the AI switch off, TMDB recommendations from their best-rated titles. Nothing typed is stored.
 *
 * Lines: `{"type":"title","title":…}` · `{"type":"done","source":"claude"|"tmdb"}` · `{"type":"error","error":…}`.
 */

const KINDS = new Set<PideKind>(["all", "MOVIE", "SERIES"]);
const FAILED = "No pude pensar en algo ahora. Intenta otra vez en un momento.";

const strings = (value: unknown, max: number, each: number) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.slice(0, each)).slice(-max) : [];

const streamClaude =
  (timing: { claudeMs: number }): PideDeps["ask"] =>
  async (params, onItem) => {
    recordApiCall("anthropic");
    const started = Date.now();
    const stream = anthropic().beta.messages.stream({
      ...(params as unknown as Parameters<ReturnType<typeof anthropic>["beta"]["messages"]["stream"]>[0]),
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    let handed = 0;
    stream.on("text", (_delta, snapshot) => {
      const items = completePicks(snapshot);
      for (; handed < items.length; handed++) onItem(items[handed]);
    });
    const message = await stream.finalMessage();
    timing.claudeMs += Date.now() - started;
    console.info("[pide] usage", JSON.stringify({ model: message.model, in: message.usage.input_tokens, cached: message.usage.cache_read_input_tokens, out: message.usage.output_tokens }));
    if (message.stop_reason === "refusal") return null;
    if (message.stop_reason === "max_tokens") console.warn("[pide] cut at max_tokens");
    const block = message.content.find((item) => item.type === "text");
    return block && block.type === "text" ? block.text : null;
  };

export const POST = async (request: Request) => {
  const user = await getLiveSessionUser();
  if (!user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(postgresRateLimitStore, [{ rule: RATE_LIMITS.pideAccount, subject: user.id }]);
  if (!limit.ok) return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text.slice(0, PIDE_TEXT_MAX) : "";
  const kind: PideKind = KINDS.has(body.kind as PideKind) ? (body.kind as PideKind) : "all";
  const userId = user.id;
  /** «Para ti hoy»: the opening picks, stored for the rest of the day. */
  const hoy = body.hoy === true;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      const send = (line: PideLine) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      const started = Date.now();
      const timing = { claudeMs: 0 };
      try {
        const sets = await loadPideSets(userId);
        const gate = await readAiGate();
        const wanted = { text, kind, history: strings(body.history, PIDE_HISTORY_MAX, PIDE_TEXT_MAX), shown: strings(body.shown, PIDE_SHOWN_MAX, 200) };
        // FIL-95: the same request, same library, within hours reuses Claude's proposals (never with the switch off).
        const hash = gate.state === "on" ? pideFingerprint(wanted, await loadLibraryVersion(userId)) : "";
        const { deps, seenProviders } = livePideDeps(sets, withPideCache(streamClaude(timing), { enabled: gate.state === "on", hash, store: dbPideCache(userId) }));
        if (gate.state !== "on") {
          const titles = await runPideFallback(userId, deps, kind);
          await ensurePideCatalog(titles, seenProviders);
          if (hoy && titles.length > 0) await saveHoy(userId, titles).catch(() => undefined);
          titles.forEach((title) => send({ type: "title", title }));
          send({ type: "done", source: "tmdb" });
          return;
        }
        const [library, recent] = await Promise.all([loadPideLibrary(userId), loadRecentArrivals(sets.platforms)]);
        let firstAt = 0;
        const outcome = await runPide(
          library,
          { ...wanted, unavailable: [], recent },
          deps,
          (title) => {
            firstAt ||= Date.now() - started;
            // The shared row first: Guardar, Ya la vi and the ficha look it up by key.
            void ensurePideCatalog([title], seenProviders).catch(() => undefined);
            send({ type: "title", title });
          },
        );
        if (!outcome) {
          send({ type: "error", error: FAILED });
          return;
        }
        if (hoy && outcome.titles.length > 0) await saveHoy(userId, outcome.titles).catch(() => undefined);
        // Counts only: never the words or the titles.
        console.info("[pide]", JSON.stringify({ hoy, ...outcome.stats, kept: outcome.titles.length, firstMs: firstAt, ms: Date.now() - started, claudeMs: timing.claudeMs }));
        send({ type: "done", source: "claude" });
      } catch (error) {
        const stop = classifyAnthropicError(error);
        if (stop) await pauseAi(stop.reason);
        console.error("[pide]", error instanceof Error ? error.message.slice(0, 200) : error);
        send({ type: "error", error: FAILED });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
};
