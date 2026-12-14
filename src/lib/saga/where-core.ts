import type { Platform } from "@/db/enums";
import {
  isAddOnChannel,
  isUserStreamingProvider,
  providerDisplayName,
} from "@/lib/streaming-platforms";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";

/**
 * The words on a saga part's chip (FIL-I77-3), pure so it can be tested: your
 * platform (TUYA), else another included one (main offers before add-on
 * channels), else rent, else buy (named as the store calls itself: «Apple TV»
 * rents, «Apple TV+» streams), else «No está en México». Null when the part's
 * availability is unknown: no chip rather than a wrong one.
 */

export type SagaWhereKind = "mine" | "included" | "rent" | "none";

export type SagaPartWhere = {
  kind: SagaWhereKind;
  /** The words on the chip, e.g. «Disney+» or «No está en México». */
  label: string;
  /** TMDB's logo for that platform (FIL-IDEA39): drawn instead of its name; null when TMDB has none. */
  logoUrl: string | null;
};

export const SAGA_WHERE_NONE_LABEL = "No está en México";

const firstMainOffer = (offers: readonly WatchProviderOffer[]) =>
  offers.find((provider) => !isAddOnChannel(provider)) ?? offers[0] ?? null;

export const resolveSagaWhere = (
  data: WatchProvidersMxData | null,
  userPlatforms: readonly Platform[],
): SagaPartWhere | null => {
  if (!data) {
    return null;
  }

  const mine = data.flatrate.find((provider) => isUserStreamingProvider(provider, userPlatforms));
  if (mine) {
    return { kind: "mine", label: providerDisplayName(mine), logoUrl: mine.logoUrl };
  }

  const included = firstMainOffer(data.flatrate);
  if (included) {
    return { kind: "included", label: providerDisplayName(included), logoUrl: included.logoUrl };
  }

  const rent = firstMainOffer(data.rent);
  if (rent) {
    return { kind: "rent", label: `Renta en ${rent.name}`, logoUrl: rent.logoUrl };
  }

  const buy = firstMainOffer(data.buy);
  if (buy) {
    return { kind: "rent", label: `Compra en ${buy.name}`, logoUrl: buy.logoUrl };
  }

  return { kind: "none", label: SAGA_WHERE_NONE_LABEL, logoUrl: null };
};
