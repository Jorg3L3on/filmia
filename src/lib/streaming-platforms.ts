import { Platform } from "@/db/enums";
import { PLATFORM_SERVICE_LABEL, PLATFORMS } from "@/lib/labels";
import { tmdbProviderLogoUrl } from "@/lib/tmdb-images";
import {
  parseStoredWatchProviders,
  type WatchProviderOffer,
  type WatchProvidersMxData,
} from "@/lib/watch-providers";

type StreamingPlatformTmdb = {
  providerIds: number[];
  nameHints: string[];
  logoPath: string;
};

/**
 * Mapa Platform → ids TMDB (watch/providers, región MX), logos JustWatch y pistas de nombre.
 *
 * JOR-157 (“Solo en mis plataformas”) usa `titleAvailableOnUserPlatforms` /
 * `applyMinePlatformsFilter`. Solo cuenta **flatrate** (incluido en la
 * suscripción). Rent y buy no califican.
 *
 * `logoPath` es el logo oficial de JustWatch vía TMDB (`/watch/providers`).
 */
export const STREAMING_PLATFORM_TMDB: Record<Platform, StreamingPlatformTmdb> = {
  NETFLIX: {
    providerIds: [8],
    nameHints: ["netflix"],
    logoPath: "/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg",
  },
  PRIME: {
    providerIds: [9, 119],
    nameHints: ["prime video", "amazon prime"],
    logoPath: "/pvske1MyAoymrs5bguRfVqYiM9a.jpg",
  },
  DISNEY: {
    providerIds: [337],
    nameHints: ["disney plus", "disney+"],
    logoPath: "/97yvRBw1GzX7fXprcF80er19ot.jpg",
  },
  MAX: {
    providerIds: [1899, 384],
    nameHints: ["max", "hbo max"],
    logoPath: "/fksCUZ9QDWZMUwL2LgMtLckROUN.jpg",
  },
  APPLE: {
    providerIds: [350, 2],
    nameHints: ["apple tv"],
    logoPath: "/2E03IAZsX4ZaUqM7tXlctEPMGWS.jpg",
  },
  PARAMOUNT: {
    providerIds: [531],
    nameHints: ["paramount plus", "paramount+"],
    logoPath: "/h5DcR0J2EESLitnhR8xLG1QymTE.jpg",
  },
  CRUNCHYROLL: {
    providerIds: [283],
    nameHints: ["crunchyroll"],
    logoPath: "/mXeC4TrcgdU6ltE9bCBCEORwSQR.jpg",
  },
  VIX: {
    providerIds: [457],
    nameHints: ["vix"],
    logoPath: "/jwRPknT20dfU1GeVqbcDXFyvtdG.jpg",
  },
  CLARO: {
    providerIds: [167],
    nameHints: ["claro video", "claro"],
    logoPath: "/21M5CpiOYGOhHj2sVPXqwt6yeTO.jpg",
  },
  MUBI: {
    providerIds: [11],
    nameHints: ["mubi"],
    logoPath: "/fj9Y8iIMFUC6952HwxbGixTQPb7.jpg",
  },
  PLUTO: {
    providerIds: [300],
    nameHints: ["pluto tv", "pluto"],
    logoPath: "/dB8G41Q6tSL5NBisrIeqByfepBc.jpg",
  },
  AMCPLUS: {
    providerIds: [526],
    nameHints: ["amc plus", "amc+"],
    logoPath: "/ovmu6uot1XVvsemM2dDySXLiX57.jpg",
  },
  CURIOSITY: {
    providerIds: [190],
    nameHints: ["curiosity"],
    logoPath: "/oR1aNm1Qu9jQBkW4VrGPWhqbC3P.jpg",
  },
  LIONSGATE: {
    providerIds: [561],
    nameHints: ["lionsgate"],
    logoPath: "/e2hCUg2Z3sJ6yWF9NLU24SIKeWa.jpg",
  },
};

export const streamingPlatformLogoUrl = (platform: Platform) =>
  tmdbProviderLogoUrl(STREAMING_PLATFORM_TMDB[platform].logoPath, "w92");

export const parseStoredStreamingPlatforms = (value: unknown): Platform[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const selected = new Set<Platform>();
  for (const item of value) {
    if (typeof item === "string" && PLATFORMS.includes(item as Platform)) {
      selected.add(item as Platform);
    }
  }

  return PLATFORMS.filter((platform) => selected.has(platform));
};

const normalizeProviderName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[+]/g, " plus ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const PLATFORM_NAME_MATCH: Record<Platform, (normalized: string) => boolean> = {
  NETFLIX: (normalized) => normalized.includes("netflix"),
  PRIME: (normalized) =>
    normalized.includes("prime video") ||
    normalized.includes("amazon prime") ||
    normalized === "prime",
  DISNEY: (normalized) => normalized.includes("disney"),
  MAX: (normalized) => normalized === "max" || normalized.includes("hbo max"),
  APPLE: (normalized) => normalized.includes("apple tv"),
  PARAMOUNT: (normalized) => normalized.includes("paramount"),
  CRUNCHYROLL: (normalized) => normalized.includes("crunchyroll"),
  VIX: (normalized) =>
    normalized === "vix" ||
    normalized.startsWith("vix ") ||
    normalized.includes(" vix"),
  CLARO: (normalized) => normalized.includes("claro"),
  MUBI: (normalized) => normalized.includes("mubi"),
  PLUTO: (normalized) =>
    normalized === "pluto" || normalized.includes("pluto tv"),
  AMCPLUS: (normalized) =>
    normalized.includes("amc plus") || normalized === "amc+",
  CURIOSITY: (normalized) => normalized.includes("curiosity"),
  LIONSGATE: (normalized) => normalized.includes("lionsgate"),
};

const nameMatchesPlatform = (normalized: string, platform: Platform) =>
  PLATFORM_NAME_MATCH[platform](normalized);

export const matchWatchProviderPlatform = (
  provider: Pick<WatchProviderOffer, "providerId" | "name">,
): Platform | null => {
  for (const platform of PLATFORMS) {
    if (STREAMING_PLATFORM_TMDB[platform].providerIds.includes(provider.providerId)) {
      return platform;
    }
  }

  const normalized = normalizeProviderName(provider.name);
  if (!normalized) {
    return null;
  }

  for (const platform of PLATFORMS) {
    if (nameMatchesPlatform(normalized, platform)) {
      return platform;
    }
  }

  return null;
};

/** «HBO Max Amazon Channel», «MGM+ Apple TV Channel», «… Premium»: add-ons sold apart (UX-04). */
export const isAddOnChannel = (provider: Pick<WatchProviderOffer, "name">) =>
  /\b(channel|premium)\b/i.test(provider.name);

/**
 * One name per service across the app (UX-04): «HBO Max», «Paramount+», whatever TMDB calls the
 * main offer. Add-on channels keep their own name, with the service inside it spelled the same.
 */
export const providerDisplayName = (provider: Pick<WatchProviderOffer, "providerId" | "name">) => {
  const platform = isAddOnChannel(provider) ? null : matchWatchProviderPlatform(provider);
  if (platform) {
    return PLATFORM_SERVICE_LABEL[platform];
  }
  return provider.name
    .replace(/\bParamount Plus\b/g, "Paramount+")
    .replace(/^Max\b/, "HBO Max");
};

/** «Tuya» (UX-04): the user's own subscription, never an add-on channel of it. */
export const isUserStreamingProvider = (
  provider: Pick<WatchProviderOffer, "providerId" | "name">,
  userPlatforms: readonly Platform[],
) => {
  if (userPlatforms.length === 0 || isAddOnChannel(provider)) {
    return false;
  }

  const matched = matchWatchProviderPlatform(provider);
  return matched != null && userPlatforms.includes(matched);
};

export const primaryAvailabilityPlatform = (
  providers: readonly Pick<WatchProviderOffer, "providerId" | "name">[] | undefined,
  fallback: Platform | null = null,
  preferredPlatforms: readonly Platform[] = [],
): Platform | null => {
  const list = providers ?? [];

  if (preferredPlatforms.length > 0) {
    for (const provider of list) {
      const matched = matchWatchProviderPlatform(provider);
      if (matched && preferredPlatforms.includes(matched)) {
        return matched;
      }
    }
  }

  for (const provider of list) {
    const matched = matchWatchProviderPlatform(provider);
    if (matched) {
      return matched;
    }
  }

  return fallback;
};

/**
 * The platform a deck card names (FIL-I41-14). `platform` was already chosen for this user
 * when the card was built (`toCoverflowTitle` with their platforms), so it wins whenever the
 * title still streams there; otherwise the first TMDB provider, as before.
 */
export const deckAvailabilityPlatform = (title: {
  flatrateProviders?: readonly Pick<WatchProviderOffer, "providerId" | "name">[];
  platform: Platform | null;
}): Platform | null =>
  primaryAvailabilityPlatform(title.flatrateProviders, title.platform, title.platform ? [title.platform] : []);

/**
 * Where a title streams now: TMDB data wins once fetched (even if empty); the saved
 * «Dónde la vi» platform is only a stand-in for titles never checked against TMDB.
 */
export const currentAvailabilityPlatform = (
  watchProviders: WatchProvidersMxData | null,
  savedPlatform: Platform | null,
  preferredPlatforms: readonly Platform[] = [],
): Platform | null =>
  primaryAvailabilityPlatform(
    watchProviders?.flatrate,
    watchProviders ? null : savedPlatform,
    preferredPlatforms,
  );

export type PosterAvailabilityBadge = {
  platform: Platform | null;
  extraCount: number;
  firstProvider: WatchProviderOffer | null;
};

/** Badge for poster corners: preferred MX flatrate, else first available. No data → null. */
export const resolvePosterAvailabilityBadge = (
  watchProvidersMx: unknown,
  preferredPlatforms: readonly Platform[] = [],
): PosterAvailabilityBadge | null => {
  const data = parseStoredWatchProviders(watchProvidersMx);
  const flatrate = data?.flatrate ?? [];
  if (flatrate.length === 0) {
    return null;
  }

  const platform = primaryAvailabilityPlatform(flatrate, null, preferredPlatforms);
  const matched = new Set<Platform>();
  for (const provider of flatrate) {
    const mapped = matchWatchProviderPlatform(provider);
    if (mapped) {
      matched.add(mapped);
    }
  }

  if (platform) {
    return {
      platform,
      extraCount: Math.max(0, matched.size - 1),
      firstProvider: null,
    };
  }

  return {
    platform: null,
    extraCount: Math.max(0, flatrate.length - 1),
    firstProvider: flatrate[0] ?? null,
  };
};

/**
 * El título está incluido (flatrate) en al menos una plataforma del usuario.
 * Rent/buy no cuentan: el filtro es “disponible en mis suscripciones”.
 */
export const titleAvailableOnUserPlatforms = (
  data: WatchProvidersMxData | null | undefined,
  userPlatforms: readonly Platform[],
) => {
  if (!data || userPlatforms.length === 0) {
    return false;
  }

  return data.flatrate.some((provider) =>
    isUserStreamingProvider(provider, userPlatforms),
  );
};

/**
 * «En mis plataformas» for one Catalog row (FIL-I30-1): whether it is included
 * on one of the user's platforms, and which one (TMDB's order). Null when it
 * was never checked against TMDB or the user saved no platforms: unknown.
 */
export const mineAvailability = (
  watchProvidersMx: unknown,
  userPlatforms: readonly Platform[],
): { onMine: boolean | null; minePlatform: Platform | null } => {
  const data = parseStoredWatchProviders(watchProvidersMx);
  if (!data || userPlatforms.length === 0) {
    return { onMine: null, minePlatform: null };
  }
  const minePlatform =
    data.flatrate
      .map((provider) => matchWatchProviderPlatform(provider))
      .find((platform): platform is Platform => platform != null && userPlatforms.includes(platform)) ?? null;
  return { onMine: minePlatform !== null, minePlatform };
};

export type MinePlatformsFilterResult<T> = {
  visible: T[];
  missingCache: number;
};

type PlatformFilterable = { watchProvidersMx?: unknown; platform?: Platform | null };

/**
 * Post-filtro de catálogo (JOR-157).
 *
 * - Pasa si algún provider **flatrate** coincide con las plataformas del usuario,
 *   o si la plataforma guardada en el título (`platform`) es una de ellas — es la
 *   misma que muestran las tarjetas cuando TMDB no la lista.
 * - Sin cache `watchProvidersMx` ni plataforma guardada: se excluye, salvo
 *   `includeMissingCache` (Qué ver: unknown ≠ “no está en tus plataformas”).
 * - Prefs vacías: ningún título pasa (la UI debe mostrar CTA a `/perfil`).
 */
export const applyMinePlatformsFilter = <T extends PlatformFilterable>(
  titles: readonly T[],
  userPlatforms: readonly Platform[],
  options: { includeMissingCache?: boolean } = {},
): MinePlatformsFilterResult<T> => {
  if (userPlatforms.length === 0) {
    return { visible: [], missingCache: 0 };
  }

  const includeMissingCache = Boolean(options.includeMissingCache);
  const visible: T[] = [];
  let missingCache = 0;

  for (const title of titles) {
    const data = parseStoredWatchProviders(title.watchProvidersMx);
    if (data) {
      if (titleAvailableOnUserPlatforms(data, userPlatforms)) {
        visible.push(title);
      }
      continue;
    }

    // Never checked against TMDB: the saved «Dónde la vi» is the best guess.
    if (title.platform != null && userPlatforms.includes(title.platform)) {
      visible.push(title);
      continue;
    }
    missingCache += 1;
    if (includeMissingCache) {
      visible.push(title);
    }
  }

  return { visible, missingCache };
};

export const resolveMinePlatformsCatalog = <T extends PlatformFilterable>(
  titles: readonly T[],
  minePlatforms: boolean,
  userPlatforms: readonly Platform[],
) => {
  if (!minePlatforms) {
    return { titles: [...titles], missingCache: 0, needsSetup: false };
  }

  if (userPlatforms.length === 0) {
    return { titles: [] as T[], missingCache: 0, needsSetup: true };
  }

  const { visible, missingCache } = applyMinePlatformsFilter(titles, userPlatforms);
  return { titles: visible, missingCache, needsSetup: false };
};

export const resolveCatalogAvailability = <T extends PlatformFilterable>(
  titles: readonly T[],
  {
    platforms = [],
    minePlatforms = false,
    userPlatforms = [],
  }: {
    platforms?: readonly Platform[];
    minePlatforms?: boolean;
    userPlatforms?: readonly Platform[];
  },
) => {
  if (platforms.length > 0) {
    return resolveMinePlatformsCatalog(titles, true, platforms);
  }

  return resolveMinePlatformsCatalog(titles, minePlatforms, userPlatforms);
};

export const formatUserPlatformsList = (platforms: readonly Platform[]) => {
  const labels = platforms.map((platform) => PLATFORM_SERVICE_LABEL[platform]);
  if (labels.length === 0) {
    return "";
  }
  if (labels.length === 1) {
    return labels[0];
  }
  if (labels.length === 2) {
    return `${labels[0]} o ${labels[1]}`;
  }

  return `${labels.slice(0, -1).join(", ")} o ${labels[labels.length - 1]}`;
};

export const userStreamingProviderIds = (userPlatforms: readonly Platform[]) =>
  [...new Set(userPlatforms.flatMap((platform) => STREAMING_PLATFORM_TMDB[platform].providerIds))];
