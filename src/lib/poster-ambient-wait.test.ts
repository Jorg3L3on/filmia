import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { ensurePosterAmbient } from "@/lib/catalog-enrich";

describe("the ficha's colour and a poster that does not download (FIL-117)", () => {
  afterEach(() => mock.restoreAll());

  it("opens without the colour instead of waiting for the image", { timeout: 5000 }, async () => {
    const fetchMock = mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
    assert.equal(await ensurePosterAmbient({ id: "c1", posterPath: "/slow.jpg", posterAmbient: null }), null);
    assert.equal(fetchMock.mock.callCount(), 1);
  });

  it("downloads nothing when the row has its colour", async () => {
    const fetchMock = mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
    const row = { id: "c1", posterPath: "/x.jpg", posterAmbient: "122 146 172" };
    assert.equal(await ensurePosterAmbient(row), "122 146 172");
    assert.equal(fetchMock.mock.callCount(), 0);
  });
});
