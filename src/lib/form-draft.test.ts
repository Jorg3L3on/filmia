import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { dropDraft, keepDraft, readDraft, takeDraft } from "./form-draft";

describe("form drafts (FIL-144)", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => kept.get(key) ?? null,
          setItem: (key: string, value: string) => void kept.set(key, value),
          removeItem: (key: string) => void kept.delete(key),
        },
      },
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("gives the text back once", () => {
    keepDraft("lista:/listas/nueva", { name: "Noches", description: "De patio" }, 0);
    assert.equal(takeDraft("lista:/otra", 1), null);
    assert.deepEqual(takeDraft("lista:/listas/nueva", 1), { name: "Noches", description: "De patio" });
    assert.equal(takeDraft("lista:/listas/nueva", 1), null);
  });

  it("can be read without taking it away (FIL-156)", () => {
    keepDraft("sala:a", { texto: "El faro" }, 0);
    assert.deepEqual(readDraft("sala:a", 1), { texto: "El faro" });
    assert.deepEqual(readDraft("sala:a", 1), { texto: "El faro" });
    assert.equal(readDraft("sala:a", 60 * 60 * 1000 + 1), null);
  });

  it("forgets it after an hour, when dropped, and when unreadable", () => {
    keepDraft("a", { name: "x" }, 0);
    assert.equal(takeDraft("a", 60 * 60 * 1000 + 1), null);
    keepDraft("a", { name: "x" }, 0);
    dropDraft("a");
    assert.equal(takeDraft("a", 1), null);
    kept.set("filmia:borrador:a", "{");
    assert.equal(takeDraft("a", 1), null);
  });
});
