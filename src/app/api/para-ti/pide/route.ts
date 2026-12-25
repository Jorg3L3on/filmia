import { NextResponse } from "next/server";
import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import { recordApiCall } from "@/lib/api-usage";
import { dbPideCache, loadLibraryVersion, pideFingerprint, withPideCache } from "@/lib/pide/cache";
import { runPide, type PideDeps, type PideLine, type PideTitle } from "@/lib/pide/engine";
import { completePicks, PIDE_HISTORY_MAX, PIDE_SHOWN_MAX, PIDE_TEXT_MAX, type PideKind, type PideScope } from "@/lib/pide/request";
import { appendHoy, loadHoy, saveHoy } from "@/lib/pide/hoy";
import { isPedidoId } from "@/lib/pide/pedidos";
import { loadPedido, savePedidoAnswer } from "@/lib/pide/pedidos-store";
import { livePideDeps, loadPideLibrary, loadPideSets, loadRecentArrivals, runPideFallback, settlePideTitle } from "@/lib/pide/store";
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
 * the AI switch off, TMDB recommendations from their best-rated titles.
 *
 * FIL-128 · the body also says where from (`scope`: only their platforms, or anywhere) and which
 * conversation this belongs to. `pedido` is the conversation's id (made by the page): the answer
 * is kept there with the person's words, for «Tus pedidos», and a refine reads what was said and
 * shown from it. `hoy` + `more` is «Otra tanda» for today's deck. Each card's extras (scores,
 * runtime, genres, poster colour) follow the title in their own line. The words are stored only
 * in the person's own pedido, which they can delete; logs never carry words or titles.
 *
 * Lines: `{"type":"title","title":…}` · `{"type":"details","key":…,"details":…}` ·
 * `{"type":"done","source":"claude"|"tmdb","pedido"?:…}` · `{"type":"error","error":…}`.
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
  /** «Para ti hoy»: the opening picks, stored for the rest of the day. `more` adds another batch to it. */
  const hoy = body.hoy === true;
  const more = body.more === true;
  const pedidoId = !hoy && isPedidoId(body.pedido) ? body.pedido : null;
  const label = (title: PideTitle) => `${title.name} (${title.year ?? "?"})`;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      const send = (line: PideLine) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      const started = Date.now();
      const timing = { claudeMs: 0 };
      try {
        const sets = await loadPideSets(userId);
        const gate = await readAiGate();
        const scope: PideScope = body.scope === "mine" && sets.platforms.length > 0 ? "mine" : "all";
        // What was said and shown comes from the stored conversation when there is one; the page's own lists only add to it.
        const before = pedidoId ? await loadPedido(userId, pedidoId, sets).catch(() => null) : null;
        const today = hoy && more ? ((await loadHoy(userId, sets.excluded).catch(() => null)) ?? []) : [];
        const history = (before ? before.steps : strings(body.history, PIDE_HISTORY_MAX, PIDE_TEXT_MAX)).slice(-PIDE_HISTORY_MAX);
        const shown = [...new Set([...(before?.titles ?? []).map(label), ...today.map(label), ...strings(body.shown, PIDE_SHOWN_MAX, 200)])].slice(-PIDE_SHOWN_MAX);
        const wanted = { text, kind, history: more && history.length > 0 ? history.slice(0, -1) : history, shown, scope };
        // «Otra tanda» of a conversation asks its last words again, with everything shown so far.
        if (more && !hoy && before && before.steps.length > 0) wanted.text = before.steps[before.steps.length - 1]!;
        // FIL-95: the same request, same library, within hours reuses Claude's proposals (never with the switch off).
        const hash = gate.state === "on" ? pideFingerprint(wanted, await loadLibraryVersion(userId)) : "";
        const { deps, seenProviders } = livePideDeps(sets, withPideCache(streamClaude(timing), { enabled: gate.state === "on", hash, store: dbPideCache(userId) }));
        // The shared row first: Guardar, Ya la vi and the ficha look it up by key. It also gives the card its extras.
        deps.details = (title) => settlePideTitle(title, seenProviders);
        /** Keeps the answer where it belongs: today's deck, or the person's conversation. In the order the cards arrived. */
        const keep = async (titles: readonly PideTitle[]) => {
          if (titles.length === 0) return undefined;
          if (hoy) {
            await (more ? appendHoy(userId, titles) : saveHoy(userId, titles)).catch(() => undefined);
            return undefined;
          }
          if (!pedidoId) return undefined;
          return (await savePedidoAnswer(userId, pedidoId, more && before ? null : wanted.text, titles).catch(() => null)) ?? undefined;
        };
        if (gate.state !== "on") {
          const titles = await runPideFallback(userId, deps, kind);
          titles.forEach((title) => send({ type: "title", title }));
          send({ type: "done", source: "tmdb", pedido: await keep(titles) });
          return;
        }
        const [library, recent] = await Promise.all([loadPideLibrary(userId), loadRecentArrivals(sets.platforms)]);
        let firstAt = 0;
        const arrived: PideTitle[] = [];
        const outcome = await runPide(
          library,
          { ...wanted, unavailable: [], recent },
          deps,
          (title) => {
            firstAt ||= Date.now() - started;
            arrived.push(title);
            send({ type: "title", title });
          },
          (key, details) => send({ type: "details", key, details }),
        );
        if (!outcome) {
          send({ type: "error", error: FAILED });
          return;
        }
        const pedido = await keep(arrived);
        // Counts only: never the words or the titles.
        console.info(
          "[pide]",
          JSON.stringify({ hoy, more, scope, ...outcome.stats, kept: outcome.titles.length, mine: outcome.titles.filter((title) => title.where.tier === "mine").length, firstMs: firstAt, ms: Date.now() - started, claudeMs: timing.claudeMs }),
        );
        send({ type: "done", source: "claude", pedido });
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
