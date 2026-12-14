import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";
import { resolveSagaWhere } from "./where-core";

const offer = (providerId: number, name: string, logoUrl: string | null = null): WatchProviderOffer => ({
  providerId,
  name,
  logoPath: null,
  logoUrl,
});

const data = (parts: Partial<WatchProvidersMxData>): WatchProvidersMxData => ({
  link: null,
  flatrate: [],
  rent: [],
  buy: [],
  ...parts,
});

const DISNEY = offer(337, "Disney Plus", "https://image.tmdb.org/t/p/w92/disney.jpg");
const NETFLIX = offer(8, "Netflix");
const APPLE = offer(2, "Apple TV", "https://image.tmdb.org/t/p/w92/apple.jpg");
const GOOGLE = offer(3, "Google Play Movies");

describe("resolveSagaWhere", () => {
  it("marks the user's own platform as TUYA, even when another comes first", () => {
    const where = resolveSagaWhere(data({ flatrate: [NETFLIX, DISNEY] }), ["DISNEY"]);
    assert.deepEqual(where, { kind: "mine", label: "Disney+", logoUrl: "https://image.tmdb.org/t/p/w92/disney.jpg" });
  });

  it("names another included platform when none is the user's", () => {
    const where = resolveSagaWhere(data({ flatrate: [NETFLIX], rent: [APPLE] }), ["DISNEY"]);
    assert.deepEqual(where, { kind: "included", label: "Netflix", logoUrl: null });
  });

  it("falls back to rent, then to buy", () => {
    assert.deepEqual(resolveSagaWhere(data({ rent: [APPLE], buy: [GOOGLE] }), []), {
      kind: "rent",
      label: "Renta en Apple TV",
      logoUrl: "https://image.tmdb.org/t/p/w92/apple.jpg",
    });
    assert.deepEqual(resolveSagaWhere(data({ buy: [GOOGLE] }), []), {
      kind: "rent",
      label: "Compra en Google Play Movies",
      logoUrl: null,
    });
  });

  it("says «No está en México» when there is no way to see it", () => {
    assert.deepEqual(resolveSagaWhere(data({}), ["NETFLIX"]), { kind: "none", label: "No está en México", logoUrl: null });
  });

  it("prefers the main offer over an add-on channel for an included part", () => {
    const channel = offer(1825, "HBO Max Amazon Channel");
    const where = resolveSagaWhere(data({ flatrate: [channel, NETFLIX] }), []);
    assert.deepEqual(where, { kind: "included", label: "Netflix", logoUrl: null });
  });

  it("never marks an add-on channel of the user's platform as TUYA", () => {
    const channel = offer(1825, "HBO Max Amazon Channel");
    const where = resolveSagaWhere(data({ flatrate: [channel] }), ["MAX"]);
    assert.equal(where?.kind, "included");
  });

  it("returns null when availability is unknown", () => {
    assert.equal(resolveSagaWhere(null, ["NETFLIX"]), null);
  });
});
