import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { redirect } from "next/navigation";
import { actionErrorMessage, answerOr, SAVE_OFFLINE } from "@/lib/action-answer";
import { parseQueuePlace } from "@/lib/queue-place";
import { NEXT_UNEXPECTED_RESPONSE } from "@/lib/session-expired-copy";
import { QUEUE_NOTE_MAX, REVIEW_MAX, reviewMax } from "@/lib/text-limits";

const failed = (error: string) => ({ ok: false as const, error });

/** FIL-138 · a save that never arrives is an answer to read, not a broken page. */
describe("answerOr", () => {
  it("gives back the answer when there is one", async () => {
    assert.deepEqual(await answerOr<{ ok: boolean }>(async () => ({ ok: true }), failed), { ok: true });
  });

  it("turns a cut connection into an error in Spanish", async () => {
    for (const words of ["Failed to fetch", "Load failed"]) {
      const answer = await answerOr(async () => {
        throw new TypeError(words);
      }, failed);
      assert.deepEqual(answer, { ok: false, error: SAVE_OFFLINE });
    }
  });

  it("lets a redirect of Next through", async () => {
    await assert.rejects(
      answerOr(async () => redirect("/listas"), () => {
        throw new Error("the redirect was taken for a failure");
      }),
      /NEXT_REDIRECT/,
    );
  });
});

describe("actionErrorMessage", () => {
  it("keeps our own words and never shows the browser's or Next's", () => {
    assert.equal(actionErrorMessage(new Error("Título no encontrado.")), "Título no encontrado.");
    assert.equal(actionErrorMessage(new TypeError("Failed to fetch"), "No se pudo quitar."), SAVE_OFFLINE);
    assert.equal(actionErrorMessage(new Error(NEXT_UNEXPECTED_RESPONSE), "No se pudo quitar."), "No se pudo quitar.");
  });
});

describe("reviewMax", () => {
  it("never asks for less than what is already written", () => {
    assert.equal(reviewMax(null), REVIEW_MAX);
    assert.equal(reviewMax("a".repeat(700)), 700);
  });
});

describe("parseQueuePlace", () => {
  it("reads a place and refuses anything odd", () => {
    assert.deepEqual(parseQueuePlace({ position: 3, queueNote: " Con Ana " }), { position: 3, queueNote: "Con Ana" });
    assert.equal(parseQueuePlace({ position: 1, queueNote: "x".repeat(500) })?.queueNote?.length, QUEUE_NOTE_MAX);
    for (const odd of [null, undefined, "3", { position: -1 }, { position: 1.5 }, { position: "1" }, {}]) {
      assert.equal(parseQueuePlace(odd), null);
    }
  });
});
