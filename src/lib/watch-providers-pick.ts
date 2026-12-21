import type { Platform } from "@/db";
import { isUserStreamingProvider, providerDisplayName } from "@/lib/streaming-platforms";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";

export type OfferMode = "included" | "rent" | "buy" | "rent-buy";

export type WatchOffer = {
  provider: WatchProviderOffer;
  mode: OfferMode;
  mine: boolean;
};

export type WatchPlan = {
  /** The one big button: your platform that includes it, else any that includes it, else rent, else buy. */
  main: WatchOffer | null;
  /** Every other platform, once each. */
  others: WatchOffer[];
};

/** One entry per platform name: Netflix and «Netflix Basic with Ads» are the same card (FIL-I59). */
export const offerKey = (provider: WatchProviderOffer) => providerDisplayName(provider).toLowerCase();

export const planWatchOffers = (
  data: WatchProvidersMxData | null,
  userPlatforms: readonly Platform[],
): WatchPlan => {
  if (!data) {
    return { main: null, others: [] };
  }

  const byName = new Map<string, WatchOffer>();
  const add = (providers: WatchProviderOffer[], kind: "included" | "rent" | "buy") => {
    for (const provider of providers) {
      const key = offerKey(provider);
      const seen = byName.get(key);
      if (!seen) {
        byName.set(key, { provider, mode: kind, mine: isUserStreamingProvider(provider, userPlatforms) });
        continue;
      }
      if (seen.mode === "included" || kind === "included" || seen.mode === kind) {
        continue;
      }
      seen.mode = "rent-buy";
    }
  };
  add(data.flatrate, "included");
  add(data.rent, "rent");
  add(data.buy, "buy");

  const all = [...byName.values()];
  const rank = (offer: OfferMode) => (offer === "included" ? 0 : offer === "rent" || offer === "rent-buy" ? 1 : 2);
  const main =
    all.find((offer) => offer.mode === "included" && offer.mine) ??
    all.find((offer) => offer.mode === "included") ??
    all.find((offer) => offer.mode === "rent" || offer.mode === "rent-buy") ??
    all.find((offer) => offer.mode === "buy") ??
    null;

  const others = all
    .filter((offer) => offer !== main)
    .sort((left, right) => {
      if (left.mine !== right.mine) {
        return left.mine ? -1 : 1;
      }
      return rank(left.mode) - rank(right.mode);
    });

  return { main, others };
};

export const offerTypeLabel = (mode: OfferMode) =>
  mode === "included" ? "Incluido" : mode === "rent-buy" ? "Rentar o comprar" : mode === "rent" ? "Rentar" : "Comprar";
