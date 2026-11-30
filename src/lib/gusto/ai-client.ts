import { anthropic, classifyAnthropicError, pauseAi, readAiGate } from "@/lib/ai/store";
import type { BatchAnswer, BatchRequest } from "@/lib/gusto/batch-job";
import type { AiClient } from "@/lib/gusto/jobs-store";

/**
 * «Tu gusto»'s Claude jobs over the real Message Batches API (FIL-I64-3…5), through the master AI
 * switch (FIL-55): `readAiGate` decides, `pauseAi` stops everyone on a billing or auth refusal.
 */
export const gustoAiClient: AiClient = {
  gate: readAiGate,
  pauseAi,
  classify: classifyAnthropicError,
  batchStatus: async (batchId) => ((await anthropic().messages.batches.retrieve(batchId)).processing_status === "ended" ? "ended" : "processing"),
  batchResults: async (batchId) => {
    const answers: BatchAnswer[] = [];
    for await (const item of await anthropic().messages.batches.results(batchId)) {
      if (item.result.type !== "succeeded" || item.result.message.stop_reason === "refusal") {
        console.warn(
          `[gusto] ${item.custom_id}: ${item.result.type}`,
          item.result.type === "errored" ? JSON.stringify(item.result.error).slice(0, 300) : item.result.type === "succeeded" ? "refusal" : "",
        );
        answers.push({ customId: item.custom_id, text: null });
        continue;
      }
      if (item.result.message.stop_reason === "max_tokens") console.warn(`[gusto] ${item.custom_id}: cut at max_tokens`);
      const text = item.result.message.content.find((block) => block.type === "text");
      answers.push({ customId: item.custom_id, text: text && text.type === "text" ? text.text : null });
    }
    return answers;
  },
  submit: async (requests: readonly BatchRequest[]) =>
    (
      await anthropic().messages.batches.create({
        requests: requests as Parameters<ReturnType<typeof anthropic>["messages"]["batches"]["create"]>[0]["requests"],
      })
    ).id,
};

/**
 * The client the nightly crons use: the real one, except on a local dev server started with
 * FILMIA_FAKE_AI=1 (never in production), where the fake reader answers so the crons run end to
 * end without Claude (FIL-I65-6).
 */
export const nightAiClient = async (): Promise<AiClient> => {
  if (process.env.FILMIA_FAKE_AI === "1" && process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
    return (await import("@/lib/adn/fake-reader")).fakeAiClient().client;
  }
  return gustoAiClient;
};
