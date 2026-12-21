import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";
import { offerTypeLabel, planWatchOffers } from "@/lib/watch-providers-pick";

const offer = (providerId: number, name: string): WatchProviderOffer => ({
  providerId,
  name,
  logoPath: null,
  logoUrl: null,
});
const NETFLIX = offer(8, "Netflix");
const PRIME = offer(9, "Amazon Prime Video");
const PRIME_ADS = offer(119, "Amazon Prime Video with Ads");
const APPLE = offer(350, "Apple TV");
const GOOGLE = offer(3, "Google Play Movies");

const data = (parts: Partial<WatchProvidersMxData>): WatchProvidersMxData => ({
  link: null,
  flatrate: [],
  rent: [],
  buy: [],
  ...parts,
});

describe("which platform goes on top (FIL-93)", () => {
  it("prefers your platform that includes it", () => {
    const plan = planWatchOffers(data({ flatrate: [PRIME, NETFLIX], rent: [APPLE] }), ["NETFLIX"]);
    assert.equal(plan.main?.provider.providerId, 8);
    assert.equal(plan.main?.mode, "included");
    assert.equal(plan.main?.mine, true);
  });

  it("else the first that includes it", () => {
    const plan = planWatchOffers(data({ flatrate: [PRIME, NETFLIX], rent: [APPLE] }), ["DISNEY"]);
    assert.equal(plan.main?.provider.providerId, 9);
  });

  it("else the first that rents, else the first that sells", () => {
    assert.equal(planWatchOffers(data({ rent: [APPLE, GOOGLE], buy: [NETFLIX] }), []).main?.provider.providerId, 350);
    const bought = planWatchOffers(data({ buy: [GOOGLE, APPLE] }), []);
    assert.equal(bought.main?.provider.providerId, 3);
    assert.equal(bought.main?.mode, "buy");
  });

  it("has nothing on top when nobody offers it", () => {
    assert.equal(planWatchOffers(data({}), []).main, null);
    assert.equal(planWatchOffers(null, []).main, null);
  });
});

describe("one card per platform (FIL-93)", () => {
  it("never repeats a platform, on top or below", () => {
    const plan = planWatchOffers(
      data({ flatrate: [PRIME, PRIME_ADS], rent: [PRIME, APPLE], buy: [APPLE, GOOGLE] }),
      [],
    );
    const names = [plan.main, ...plan.others].map((entry) => entry?.provider.name);
    assert.equal(new Set(names).size, names.length);
    assert.equal(plan.main?.provider.providerId, 9);
    assert.equal(plan.others.length, 2);
  });

  it("marks a platform that rents and sells as «Rentar o comprar»", () => {
    const plan = planWatchOffers(data({ rent: [APPLE], buy: [APPLE] }), []);
    assert.equal(plan.main?.mode, "rent-buy");
    assert.equal(offerTypeLabel(plan.main!.mode), "Rentar o comprar");
  });

  it("keeps «Incluido» when a platform also rents", () => {
    const plan = planWatchOffers(data({ flatrate: [NETFLIX], rent: [NETFLIX] }), []);
    assert.equal(plan.main?.mode, "included");
    assert.equal(plan.others.length, 0);
  });

  it("lists yours first below the button", () => {
    const plan = planWatchOffers(data({ flatrate: [PRIME, NETFLIX, APPLE] }), ["APPLE"]);
    assert.equal(plan.main?.provider.providerId, 350);
    assert.deepEqual(plan.others.map((entry) => entry.provider.providerId), [9, 8]);
  });
});
