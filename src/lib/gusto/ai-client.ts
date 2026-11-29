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
        answers.push({ customId: item.custom_id, text: null });
        continue;
      }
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
