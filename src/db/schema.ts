import { relations } from "drizzle-orm";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import {
  FILMIA_LIST_SOURCE_VALUES,
  LIST_INVITE_KIND_VALUES,
  LIST_JOIN_REQUEST_STATUS_VALUES,
  LIST_KIND_VALUES,
  LIST_ROLE_VALUES,
  PLATFORM_VALUES,
  SERIES_STATUS_VALUES,
  TITLE_KIND_VALUES,
} from "@/db/enums";
import type { ArrivalOrigin, CrawlStatus } from "@/lib/recien-llego/origins";

export const titleKindEnum = pgEnum("TitleKind", TITLE_KIND_VALUES);
export const seriesStatusEnum = pgEnum("SeriesStatus", SERIES_STATUS_VALUES);
export const platformEnum = pgEnum("Platform", PLATFORM_VALUES);
export const listKindEnum = pgEnum("ListKind", LIST_KIND_VALUES);
/** A member's role on a shared list. The owner is `List.userId`, never a member row. */
export const listRoleEnum = pgEnum("ListRole", LIST_ROLE_VALUES);
export const listInviteKindEnum = pgEnum("ListInviteKind", LIST_INVITE_KIND_VALUES);
export const filmiaListSourceEnum = pgEnum("FilmiaListSource", FILMIA_LIST_SOURCE_VALUES);
export const listJoinRequestStatusEnum = pgEnum("ListJoinRequestStatus", LIST_JOIN_REQUEST_STATUS_VALUES);

// FIL-54: the values and their `{ MOVIE: "MOVIE", … }` objects live in `@/db/enums` (client-safe).
export {
  ListInviteKind,
  ListJoinRequestStatus,
  ListKind,
  ListRole,
  Platform,
  SeriesStatus,
  TitleKind,
} from "@/db/enums";

export const users = pgTable(
  "User",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    /** Null for accounts that only sign in with Google. */
    passwordHash: text("passwordHash"),
    /** Google `sub` claim; set when the account signs in with Google. */
    googleId: text("googleId"),
    name: text("name"),
    streamingPlatforms: jsonb("streamingPlatforms").notNull().default([]),
    /** `{ weekday: "23:30", weekend: "01:00" }` — when the night ends (Esta noche fit). */
    nightEndsAt: jsonb("nightEndsAt").notNull().default({}),
    /** Bienvenida finished or skipped; null = still gated to /bienvenida. Backfilled = createdAt for older accounts. */
    onboardedAt: timestamp("onboardedAt", { precision: 3, mode: "date" }),
    /** Resume pointer (OnboardingStepId) while the Bienvenida is in progress. */
    onboardingStep: text("onboardingStep"),
    /** Signed into every session token; bumping it (password change) revokes older sessions. */
    sessionVersion: integer("sessionVersion").notNull().default(0),
    /** Admin panel (FIL-I37): last authenticated request, written at most every 15 min. */
    lastActiveAt: timestamp("lastActiveAt", { precision: 3, mode: "date" }),
    /**
     * FIL-I50-5 · «Avisos de Juegos» in Perfil: the weekly tanda and a new game. Only matters with
     * «Avisos» on (a PushSubscription); turning it off leaves every other push as it is.
     */
    juegosPush: boolean("juegosPush").notNull().default(true),
    /**
     * FIL-I53-3 · «Te retaron» in Perfil: at most one push a day when someone sends a reto. Its own
     * switch: «Avisos de Extras» does not turn it off, and the other way round.
     */
    retosPush: boolean("retosPush").notNull().default(true),
    /**
     * FIL-I53-6 · «Usar mis notas en juegos»: Duelo de gustos may show this person's own ratings
     * (`Title.rating`) to whom they duel. Off by default; turning it off cancels open duels.
     */
    juegosNotas: boolean("juegosNotas").notNull().default(false),
    /**
     * FIL-128 · Para ti's switches, remembered: `{ mine, movies, series }` («Mis plataformas»,
     * «Películas», «Series»). Empty means all three on.
     */
    paraTiPrefs: jsonb("paraTiPrefs").notNull().default({}),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("User_email_key").on(table.email),
    index("User_email_idx").on(table.email),
    uniqueIndex("User_googleId_key").on(table.googleId),
  ],
);

/**
 * One row per film/series, shared by every user and keyed by `(tmdbId, kind)`.
 * Holds everything that comes from TMDB/OMDb or is derived from it; users never
 * edit it. Personal data (rating, review, watchedAt…) lives on `Title`.
 */
export const catalog = pgTable(
  "Catalog",
  {
    id: text("id").primaryKey(),
    tmdbId: integer("tmdbId").notNull(),
    kind: titleKindEnum("kind").notNull(),
    /**
     * Mexican-facing title (FIL-I48-1). Preference: the first MX alternative
     * that differs from `originalName`; otherwise the es-MX title from the
     * details response (`language=es-MX`).
     */
    name: text("name").notNull(),
    /** TMDB's original title (`original_title` / `original_name`). */
    originalName: text("originalName"),
    /**
     * Extra search strings (FIL-I48-1), not a second display name. Order:
     * the MX alternative, the original title, then the en-US title when it
     * differs from those. Anything equal to `name` is left out.
     */
    alternateNames: jsonb("alternateNames").notNull().default([]),
    year: integer("year"),
    posterPath: text("posterPath"),
    backdropPath: text("backdropPath"),
    runtimeMinutes: integer("runtimeMinutes"),
    /** Movies: worldwide box office in USD from TMDB `revenue` (FIL-I70-1); null when unknown. */
    revenueUsd: bigint("revenueUsd", { mode: "number" }),
    /** Movies: production budget in USD from TMDB `budget` (FIL-I72-2); null when unknown. */
    budgetUsd: bigint("budgetUsd", { mode: "number" }),
    imdbId: text("imdbId"),
    imdbRating: real("imdbRating"),
    imdbVotes: integer("imdbVotes"),
    /** OMDb `Awards` text, e.g. "Won 2 Oscars. 23 wins & 12 nominations total." */
    awards: text("awards"),
    /** Rotten Tomatoes Tomatometer 0–100 from OMDb `Ratings` (FIL-I36). */
    rtScore: integer("rtScore"),
    /** Metacritic Metascore 0–100 from OMDb (FIL-I36). */
    metascore: integer("metascore"),
    overview: text("overview"),
    tmdbGenres: jsonb("tmdbGenres").notNull().default([]),
    /** Esta noche (Hoy): TMDB keywords `[{ id, name }]` for the taste vector. */
    tmdbKeywords: jsonb("tmdbKeywords").notNull().default([]),
    /** Esta noche: `[{ id, name, role: "director" | "creator" | "cast" }]`. */
    tmdbPeople: jsonb("tmdbPeople").notNull().default([]),
    originalLanguage: text("originalLanguage"),
    watchProvidersMx: jsonb("watchProvidersMx"),
    watchProvidersFetchedAt: timestamp("watchProvidersFetchedAt", {
      precision: 3,
      mode: "date",
    }),
    /** When a flatrate MX offer appeared after a look without one — drives «Acaba de llegar». */
    availableSince: timestamp("availableSince", { precision: 3, mode: "date" }),
    /**
     * FIL-IDEA42 · what stamped `availableSince` (`ArrivalOrigin`: revision, estreno, recorrido).
     * Set once with the stamp; null on arrivals stamped before the column existed.
     */
    arrivalOrigin: text("arrivalOrigin").$type<ArrivalOrigin>(),
    /** Space-separated RGB (`"122 146 172"`) sampled server-side for the sala glow. */
    posterAmbient: text("posterAmbient"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("Catalog_tmdbId_kind_key").on(table.tmdbId, table.kind),
    index("Catalog_imdbId_idx").on(table.imdbId),
    index("Catalog_watchProvidersFetchedAt_idx").on(table.watchProvidersFetchedAt),
  ],
);

/**
 * A user's entry for one catalog film: everything personal (rating, review,
 * where they watched it, when, series progress). The film itself — name,
 * poster, credits, availability… — lives on `Catalog`; reads flatten the two
 * with `flattenTitle`. One entry per film per user.
 */
export const titles = pgTable(
  "Title",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id),
    rating: integer("rating"),
    /**
     * FIL-I26 · ¿Las viste?: what «me gustó» (8) / «no tanto» (4) told the engine. Never shown as
     * stars, never in averages: `rating` stays the person's own; the engine reads `rating ?? impliedRating`.
     */
    impliedRating: integer("impliedRating"),
    review: text("review"),
    platform: platformEnum("platform"),
    watchedAt: timestamp("watchedAt", { precision: 3, mode: "date" }),
    /**
     * FIL-I50 · Juegos: «vista alguna vez», answered in a game. `watchedAt` is still set (every
     * «la vio» reader keeps working) but it is not a diary date: the diary, «Tu año en cine» and the
     * week strip skip these rows. Logging the film with a date from the ficha sets it back to false.
     */
    watchedUndated: boolean("watchedUndated").notNull().default(false),
    seriesStatus: seriesStatusEnum("seriesStatus"),
    seriesSeason: integer("seriesSeason"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("Title_userId_idx").on(table.userId),
    index("Title_catalogId_idx").on(table.catalogId),
    uniqueIndex("Title_userId_catalogId_key").on(table.userId, table.catalogId),
    index("Title_userId_watchedAt_idx").on(table.userId, table.watchedAt),
    index("Title_rating_idx").on(table.rating),
    index("Title_seriesStatus_idx").on(table.seriesStatus),
    index("Title_userId_seriesStatus_idx").on(table.userId, table.seriesStatus),
  ],
);

export const lists = pgTable(
  "List",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    kind: listKindEnum("kind").notNull().default("COLLECTION"),
    slug: text("slug"),
    /** YEAR_TOP only: the release year the top 10 is about (slug `top-{year}`). */
    year: integer("year"),
    /** Shared lists: a link only creates a join request the owner approves. */
    requireApproval: boolean("requireApproval").notNull().default(true),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("List_userId_slug_key").on(table.userId, table.slug),
    index("List_userId_idx").on(table.userId),
    index("List_kind_idx").on(table.kind),
  ],
);

/**
 * A film in a list. Keyed by the shared `Catalog` row (FIL-I18), not by anyone's
 * `Title`: on a shared list an editor adds films the owner never saved, and
 * deleting your own entry no longer removes it from other people's lists.
 */
export const listItems = pgTable(
  "ListItem",
  {
    listId: text("listId")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    /** Who put it there; null once that account is gone («usuario eliminado»). */
    addedByUserId: text("addedByUserId").references(() => users.id, {
      onDelete: "set null",
    }),
    position: integer("position").notNull().default(0),
    queueNote: text("queueNote"),
    addedAt: timestamp("addedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    /** «Vamos con esta» (FIL-I19-3): the film the group picked; one per list, null otherwise. */
    chosenAt: timestamp("chosenAt", { precision: 3, mode: "date" }),
    chosenByUserId: text("chosenByUserId").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    primaryKey({ columns: [table.listId, table.catalogId] }),
    index("ListItem_listId_position_idx").on(table.listId, table.position),
    index("ListItem_catalogId_idx").on(table.catalogId),
  ],
);

/** People a list is shared with (FIL-I18). The owner is `List.userId` and has no row here. */
export const listMembers = pgTable(
  "ListMember",
  {
    listId: text("listId")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: listRoleEnum("role").notNull(),
    joinedAt: timestamp("joinedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.listId, table.userId] }),
    index("ListMember_userId_idx").on(table.userId),
  ],
);

/**
 * A share link. Only the sha256 of the token is stored. PERSONAL: one use,
 * expires in 7 days. GROUP: up to `maxUses`, can be switched off and on.
 */
export const listInvites = pgTable(
  "ListInvite",
  {
    id: text("id").primaryKey(),
    listId: text("listId")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    kind: listInviteKindEnum("kind").notNull(),
    role: listRoleEnum("role").notNull(),
    tokenHash: text("tokenHash").notNull(),
    createdByUserId: text("createdByUserId").references(() => users.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }),
    maxUses: integer("maxUses").notNull(),
    usedCount: integer("usedCount").notNull().default(0),
    disabledAt: timestamp("disabledAt", { precision: 3, mode: "date" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ListInvite_tokenHash_key").on(table.tokenHash),
    index("ListInvite_listId_idx").on(table.listId),
  ],
);

/** «Ana quiere unirse»: what a link creates while the list requires approval. */
export const listJoinRequests = pgTable(
  "ListJoinRequest",
  {
    id: text("id").primaryKey(),
    listId: text("listId")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    inviteId: text("inviteId").references(() => listInvites.id, { onDelete: "set null" }),
    role: listRoleEnum("role").notNull(),
    status: listJoinRequestStatusEnum("status").notNull().default("PENDING"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    decidedAt: timestamp("decidedAt", { precision: 3, mode: "date" }),
    decidedByUserId: text("decidedByUserId").references(() => users.id, {
      onDelete: "set null",
    }),
    /** When the requester saw the outcome (the neutral «no se pudo» notice). */
    seenAt: timestamp("seenAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    uniqueIndex("ListJoinRequest_pending_key")
      .on(table.listId, table.userId)
      .where(sql`"status" = 'PENDING'`),
    index("ListJoinRequest_userId_idx").on(table.userId),
  ],
);

/** Precomputed «Esta noche» decks per user (Hoy). Fit with the clock is applied at read time. */
export const tonightPicks = pgTable(
  "TonightPick",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: text("titleId")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    lens: text("lens").notNull(),
    lensName: text("lensName").notNull(),
    lensRank: integer("lensRank").notNull().default(0),
    rank: integer("rank").notNull().default(0),
    score: real("score").notNull().default(0),
    components: jsonb("components").notNull().default({}),
    reasons: jsonb("reasons").notNull().default([]),
    wildcard: integer("wildcard").notNull().default(0),
    computedAt: timestamp("computedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.lens, table.titleId] }),
    index("TonightPick_userId_lensRank_rank_idx").on(table.userId, table.lensRank, table.rank),
  ],
);

/**
 * Feedback for Esta noche: impressions, skips, «Ahora no», opens, Más/Menos así.
 * An event is about a film, not about a user's entry: `catalogId` is the identity
 * (recommendations have no `Title` yet), `titleId` is kept for events on titles the
 * user owns. Both are nullable so builds from before 0011 keep inserting.
 */
export const pickEvents = pgTable(
  "PickEvent",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: text("titleId").references(() => titles.id, { onDelete: "cascade" }),
    catalogId: text("catalogId").references(() => catalog.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    lens: text("lens"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("PickEvent_userId_createdAt_idx").on(table.userId, table.createdAt),
    index("PickEvent_userId_titleId_idx").on(table.userId, table.titleId),
    index("PickEvent_userId_catalogId_idx").on(table.userId, table.catalogId),
  ],
);

/**
 * The user's pool of recommended films (Hoy · «Recomendada»): candidates from TMDB that are
 * not in their library, ranked by the Esta noche engine and computed by the nightly cron.
 * Lenses pick from it at read time, so reading Hoy never calls TMDB. A cache like
 * `TonightPick`: safe to delete, rebuilt on the next run.
 */
export const tonightRecos = pgTable(
  "TonightReco",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull().default(0),
    score: real("score").notNull().default(0),
    components: jsonb("components").notNull().default({}),
    reasons: jsonb("reasons").notNull().default([]),
    /** `recommendations` (TMDB item-to-item from a seed) or `discover` (by genre on your platforms). */
    sourceKind: text("sourceKind").notNull(),
    /** The library film that led here, when the source was a seed. */
    seedCatalogId: text("seedCatalogId"),
    seedName: text("seedName"),
    computedAt: timestamp("computedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.catalogId] }),
    index("TonightReco_userId_rank_idx").on(table.userId, table.rank),
  ],
);

/**
 * Fixed-window counters for login, signup and password change (FIL-I10-2). `key` is
 * `<rule>:<subject>` with the subject hashed; expired rows are swept on write.
 */
export const rateLimits = pgTable("RateLimit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("resetAt", { precision: 3, mode: "date" }).notNull(),
});

/**
 * One Web Push endpoint per browser/device that turned on «Avisos» in Perfil. Having a row is
 * the opt-in; the browser's `PushSubscription.toJSON()` is stored as is. Rows the push service
 * answers 404/410 for are deleted on the next send.
 */
export const pushSubscriptions = pgTable(
  "PushSubscription",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("userAgent"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    lastSuccessAt: timestamp("lastSuccessAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    uniqueIndex("PushSubscription_endpoint_key").on(table.endpoint),
    index("PushSubscription_userId_idx").on(table.userId),
  ],
);

/**
 * «Llegó a tu plataforma» ledger: one row per arrival a user was told about. Keyed by the
 * catalog's `availableSince` stamp, so the same arrival is never sent twice and a title that
 * leaves and comes back (new stamp) counts again.
 */
export const platformAlerts = pgTable(
  "PlatformAlert",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    availableSince: timestamp("availableSince", { precision: 3, mode: "date" }).notNull(),
    platform: platformEnum("platform").notNull(),
    sentAt: timestamp("sentAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.catalogId, table.availableSince] }),
  ],
);

/**
 * Cine (FIL-I17): films in MX theaters or announced for them, materialized by the daily cron
 * from TMDB (and the IMCINE file for Mexican cinema). Rows are never deleted: a film that stops
 * showing up for 3 days turns `gone`, which is what «Ya en casa» reads.
 */
export const cinemaReleases = pgTable(
  "CinemaRelease",
  {
    catalogId: text("catalogId")
      .primaryKey()
      .references(() => catalog.id, { onDelete: "cascade" }),
    /** Commercial MX release (TMDB type 3, or IMCINE). Calendar day, no time. */
    mxReleaseDate: date("mxReleaseDate", { mode: "string" }).notNull(),
    /** `now` | `upcoming` | `gone` (see `CinemaReleaseStatus`). */
    status: text("status").notNull(),
    popularity: real("popularity").notNull().default(0),
    firstSeenAt: timestamp("firstSeenAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("lastSeenAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    /** `tmdb` | `imcine`; an IMCINE date wins over TMDB's. */
    source: text("source").notNull().default("tmdb"),
  },
  (table) => [
    index("CinemaRelease_status_mxReleaseDate_idx").on(table.status, table.mxReleaseDate),
  ],
);

/** «Lo mejor del año · según IMDb»: ten films per release year, recomputed weekly by the cron. */
export const yearTops = pgTable(
  "YearTop",
  {
    year: integer("year").notNull(),
    rank: integer("rank").notNull(),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    imdbRating: real("imdbRating").notNull(),
    imdbVotes: integer("imdbVotes").notNull(),
    computedAt: timestamp("computedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.year, table.rank] })],
);

/**
 * Hoy's second act (FIL-I47): the current top 10 per streaming platform in MX, films and series
 * apart. `popularity` comes from TMDB discover (nightly cron); `official` is Netflix's own weekly
 * list (FIL-I47-2). Only the latest snapshot is kept; `previousRank` remembers the one before it.
 */
export const serviceCharts = pgTable(
  "ServiceChart",
  {
    platform: platformEnum("platform").notNull(),
    kind: titleKindEnum("kind").notNull(),
    rank: integer("rank").notNull(),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    /** `popularity` | `official` (see `ServiceChartSource`). */
    source: text("source").notNull(),
    /** The day (MX) the snapshot was taken, or the official list's week start. */
    period: date("period", { mode: "string" }).notNull(),
    /** Rank in the previous snapshot of the same platform and kind; null = new on the list. */
    previousRank: integer("previousRank"),
    /** Official lists only: weeks in the top 10. */
    weeksOnList: integer("weeksOnList"),
    computedAt: timestamp("computedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.platform, table.kind, table.rank] })],
);

/**
 * «Llega a cines» ledger (FIL-I17-6): one row per Quiero ver film a user was told premieres in MX.
 * Keyed by the release date, so a date that moves (IMCINE) can be announced again.
 */
export const cinemaAlerts = pgTable(
  "CinemaAlert",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    mxReleaseDate: date("mxReleaseDate", { mode: "string" }).notNull(),
    sentAt: timestamp("sentAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.catalogId, table.mxReleaseDate] })],
);

/**
 * Quiero ver · vistas guardadas (FIL-I34-6): a named combination of scope, filters and order,
 * stored as its canonical URL query (`watchlistSearchParams`, without the shuffle seed). At most
 * one per user is pinned: it shows as the third cell of the scope bar.
 */
export const savedViews = pgTable(
  "SavedView",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    query: text("query").notNull(),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("SavedView_userId_idx").on(table.userId),
    uniqueIndex("SavedView_userId_pinned_key").on(table.userId).where(sql`${table.pinned}`),
  ],
);

/**
 * Admin panel (FIL-I37): real network calls to OMDb and TMDB per UTC day. One upsert per call;
 * cache hits never reach it.
 */
export const apiUsage = pgTable(
  "ApiUsage",
  {
    /** `omdb` | `tmdb`. */
    provider: text("provider").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.day] })],
);

/**
 * «Tu gusto» (FIL-I64-2): what Filmia understands of one person, one row per user, created on the
 * first write. `neverList` holds «Nunca me muestres» entries (see `src/lib/gusto/never-list.ts`),
 * `corrections` every «No es cierto» (never shown or written again), `portrait` the Claude-written
 * portrait (FIL-I64-3). `updatedAt` is set in code: it has no reliable DB default in this project.
 */
export const userTaste = pgTable("UserTaste", {
  userId: text("userId")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  neverList: jsonb("neverList").notNull().default([]),
  corrections: jsonb("corrections").notNull().default([]),
  portrait: jsonb("portrait"),
  /** «rules» | «ai». */
  portraitSource: text("portraitSource"),
  portraitAt: timestamp("portraitAt", { precision: 3, mode: "date" }),
  /** The person's signal count when the portrait was written (FIL-I64-3 «changed enough»). */
  signalsAtPortrait: integer("signalsAtPortrait").notNull().default(0),
  createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
});

/**
 * FIL-I66 · «Para ti hoy»: the picks Claude made for a person today, so Para ti opens on them
 * instead of an empty page. One row per person, replaced each day (Mexico City date). `titles`
 * is the list the page shows, with where to see each one as it was checked that day.
 */
export const paraTiHoy = pgTable("ParaTiHoy", {
  userId: text("userId")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** YYYY-MM-DD in America/Mexico_City. */
  day: text("day").notNull(),
  titles: jsonb("titles").notNull().default([]),
  createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
});

/**
 * FIL-128 · «Tus pedidos»: what a person asked Para ti and what Claude proposed, so they can come
 * back to it. `steps` are their words in order (the ask, then each refine); `titles` are the
 * cards, each with the step that brought it. Only the last 30 per person are kept, and they can
 * delete one or all. Never logged, never shared.
 */
export const paraTiPedido = pgTable(
  "ParaTiPedido",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    steps: jsonb("steps").notNull().default([]),
    titles: jsonb("titles").notNull().default([]),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("ParaTiPedido_userId_updatedAt_idx").on(table.userId, table.updatedAt)],
);

/**
 * Para ti's rows for one person, in order (`Fila[]` in `src/lib/filas/types.ts`): made at night and
 * again after the library changes, so opening Para ti only reads them. One row per person and
 * filter (`mine:all`, `all:MOVIE`…).
 */
export const paraTiFilas = pgTable(
  "ParaTiFilas",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    filtro: text("filtro").notNull(),
    /** YYYY-MM-DD in America/Mexico_City. */
    day: text("day").notNull(),
    /** What the library and the signals looked like; when it differs the rows are made again. */
    firma: text("firma").notNull(),
    filas: jsonb("filas").notNull().default([]),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.filtro] })],
);

/**
 * What a person said about a theme of Para ti («Más de esto», «Menos de esto», «Descansar esta
 * fila»), the films they were asked about, and how many days they passed a row by. They see it and
 * erase it in «Tu gusto».
 */
export const paraTiSenal = pgTable(
  "ParaTiSenal",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** A theme (`g:27`, `p:525`), a row (`genero:27`) or a question (`preg:M603`). */
    key: text("key").notNull(),
    /** The row's name when it was written, to show it in «Tu gusto». */
    label: text("label").notNull().default(""),
    /** 1 more, -1 less, 0 nothing said. */
    gusto: integer("gusto").notNull().default(0),
    restUntil: timestamp("restUntil", { precision: 3, mode: "date" }),
    /** Days in a row it was on screen and left untouched. */
    pasos: integer("pasos").notNull().default(0),
    pasoDay: text("pasoDay"),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })],
);

/**
 * FIL-95 · Claude's last answer to a Para ti request, kept a few hours per person. `hash` is a
 * sha256 of the request (never the words); `picks` are Claude's proposals (titles and reasons).
 */
export const pideCache = pgTable(
  "PideCache",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    hash: text("hash").notNull(),
    picks: jsonb("picks").notNull().default([]),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.hash] }), index("PideCache_createdAt_idx").on(table.createdAt)],
);

/** Small app-wide settings an admin changes at run time (FIL-I62: the AI reader switch). */
export const appSetting = pgTable("AppSetting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
});

/**
 * MCP connector (FIL-I20). An OAuth client: registered by DCR (`id` is a random UUID) or
 * resolved from a Client ID Metadata Document (`id` is the https URL, `isCimd`). Clients are
 * shared; what a person allowed lives on `McpOAuthGrant`.
 */
export const mcpOAuthClients = pgTable("McpOAuthClient", {
  id: text("id").primaryKey(),
  clientName: text("clientName").notNull(),
  redirectUris: text("redirectUris").array().notNull(),
  grantTypes: text("grantTypes").array().notNull(),
  responseTypes: text("responseTypes").array().notNull(),
  /** `none` (PKCE only) or `client_secret_post`; `private_key_jwt` CIMDs are stored as `none`. */
  tokenEndpointAuthMethod: text("tokenEndpointAuthMethod").notNull(),
  clientUri: text("clientUri"),
  logoUri: text("logoUri"),
  clientSecretHash: text("clientSecretHash"),
  isCimd: boolean("isCimd").notNull().default(false),
  /** CIMD only: when the document was last fetched; re-fetched after 24 h. */
  fetchedAt: timestamp("fetchedAt", { precision: 3, mode: "date" }),
  /** First successful code exchange; DCR clients that never get one are swept after 7 days. */
  firstTokenAt: timestamp("firstTokenAt", { precision: 3, mode: "date" }),
  createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
});

/** Single-use authorization code (10 min). `usedAt` is claimed with a conditional update. */
export const mcpOAuthAuthorizationCodes = pgTable(
  "McpOAuthAuthorizationCode",
  {
    id: text("id").primaryKey(),
    codeHash: text("codeHash").notNull(),
    clientId: text("clientId")
      .notNull()
      .references(() => mcpOAuthClients.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    redirectUri: text("redirectUri").notNull(),
    codeChallenge: text("codeChallenge").notNull(),
    resource: text("resource").notNull(),
    allowWrite: boolean("allowWrite").notNull().default(false),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    usedAt: timestamp("usedAt", { precision: 3, mode: "date" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("McpOAuthAuthorizationCode_codeHash_key").on(table.codeHash)],
);

/**
 * One connection a person approved: a client acting for one user, for one resource. Access
 * tokens last 24 h, refresh tokens 365 d from each rotation; the refresh token it replaced is
 * kept so a replay revokes the grant.
 */
export const mcpOAuthGrants = pgTable(
  "McpOAuthGrant",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientId: text("clientId")
      .notNull()
      .references(() => mcpOAuthClients.id, { onDelete: "cascade" }),
    authorizationCodeId: text("authorizationCodeId"),
    tokenPrefix: text("tokenPrefix").notNull(),
    tokenHash: text("tokenHash").notNull(),
    refreshTokenHash: text("refreshTokenHash").notNull(),
    previousRefreshTokenHash: text("previousRefreshTokenHash"),
    allowWrite: boolean("allowWrite").notNull().default(false),
    resource: text("resource").notNull(),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    refreshExpiresAt: timestamp("refreshExpiresAt", { precision: 3, mode: "date" }).notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    lastUsedAt: timestamp("lastUsedAt", { precision: 3, mode: "date" }),
    revokedAt: timestamp("revokedAt", { precision: 3, mode: "date" }),
    revokedReason: text("revokedReason"),
  },
  (table) => [
    uniqueIndex("McpOAuthGrant_tokenPrefix_key").on(table.tokenPrefix),
    uniqueIndex("McpOAuthGrant_refreshTokenHash_key").on(table.refreshTokenHash),
    index("McpOAuthGrant_previousRefreshTokenHash_idx").on(table.previousRefreshTokenHash),
    index("McpOAuthGrant_authorizationCodeId_idx").on(table.authorizationCodeId),
    index("McpOAuthGrant_userId_idx").on(table.userId),
  ],
);

/** Personal token for clients without OAuth (Cursor). Only the prefix and a sha256 are kept. */
export const mcpPersonalTokens = pgTable(
  "McpPersonalToken",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenPrefix: text("tokenPrefix").notNull(),
    tokenHash: text("tokenHash").notNull(),
    allowWrite: boolean("allowWrite").notNull().default(false),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    lastUsedAt: timestamp("lastUsedAt", { precision: 3, mode: "date" }),
    revokedAt: timestamp("revokedAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    uniqueIndex("McpPersonalToken_tokenPrefix_key").on(table.tokenPrefix),
    index("McpPersonalToken_userId_idx").on(table.userId),
  ],
);

/**
 * One row per POST to the token endpoint, with no secrets: which fields came and how it
 * ended. Rate-limited requests, OPTIONS and GET are not written. Kept 30 days.
 */
export const mcpOAuthTokenAttempts = pgTable(
  "McpOAuthTokenAttempt",
  {
    id: text("id").primaryKey(),
    grantType: text("grantType"),
    clientIdKind: text("clientIdKind").notNull(),
    hasCode: boolean("hasCode").notNull(),
    hasVerifier: boolean("hasVerifier").notNull(),
    hasAssertion: boolean("hasAssertion").notNull(),
    resourceKind: text("resourceKind").notNull(),
    error: text("error").notNull(),
    invalidGrantReason: text("invalidGrantReason"),
    httpStatus: integer("httpStatus").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("McpOAuthTokenAttempt_createdAt_idx").on(table.createdAt)],
);

/**
 * MCP activity (FIL-I20-6): one row per tools/call, written after the response. What Perfil →
 * Conexiones shows per connection. No arguments or results are stored. Kept 90 days.
 */
export const mcpToolCalls = pgTable(
  "McpToolCall",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** `oauth` (connectionId = McpOAuthGrant.id) or `personal_token` (McpPersonalToken.id). */
    source: text("source").notNull(),
    connectionId: text("connectionId").notNull(),
    tool: text("tool").notNull(),
    ok: boolean("ok").notNull(),
    errorCode: text("errorCode"),
    durationMs: integer("durationMs").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("McpToolCall_connectionId_createdAt_idx").on(table.connectionId, table.createdAt),
    index("McpToolCall_userId_createdAt_idx").on(table.userId, table.createdAt),
  ],
);

/**
 * Write tools' idempotency (FIL-I20-5): the first answer to `(userId, key)` is replayed for 24 h,
 * so a client that retries does not add twice. `argsHash` catches a key reused for other args.
 */
export const mcpIdempotencyKeys = pgTable(
  "McpIdempotencyKey",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    tool: text("tool").notNull(),
    argsHash: text("argsHash").notNull(),
    response: jsonb("response"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.key] }),
    index("McpIdempotencyKey_createdAt_idx").on(table.createdAt),
  ],
);

// ── Quinielas de premios (FIL-I51) ───────────────────────────────────────
// Categories and nominees live in `src/data/quinielas/<ceremonyId>.json`; these tables hold what
// changes. `ceremonyId` is the file's id («oscar-2027», «emmy-2026»), checked against the registry
// in code, so a new award or year needs no migration.

/** A ceremony open for ballots. No row = «Abre con las nominaciones». */
export const quinielaCeremonies = pgTable("QuinielaCeremony", {
  ceremonyId: text("ceremonyId").primaryKey(),
  /** Ballots close when the ceremony starts; the server refuses votes from then on. */
  closesAt: timestamp("closesAt", { precision: 3, mode: "date" }).notNull(),
  updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** One vote per person, ceremony and category («quién va a ganar»); changing it rewrites the row. */
export const quinielaVotes = pgTable(
  "QuinielaVote",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ceremonyId: text("ceremonyId").notNull(),
    categoryId: text("categoryId").notNull(),
    nomineeId: text("nomineeId").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.ceremonyId, table.categoryId] }),
    index("QuinielaVote_ceremonyId_idx").on(table.ceremonyId),
  ],
);

/** The winner of a category, entered from /admin/quinielas the night of the ceremony (and corrected there). */
export const quinielaWinners = pgTable(
  "QuinielaWinner",
  {
    ceremonyId: text("ceremonyId").notNull(),
    categoryId: text("categoryId").notNull(),
    nomineeId: text("nomineeId").notNull(),
    announcedAt: timestamp("announcedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    enteredByUserId: text("enteredByUserId").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [primaryKey({ columns: [table.ceremonyId, table.categoryId] })],
);

/**
 * An invite-only group for one ceremony (Jorge: one group per award, it does not carry over). The
 * link's token is derived from the group id, this version and AUTH_SECRET (`quinielaGroupToken`),
 * so the owner can show it again; only its sha256 is stored, and «Nuevo enlace» bumps the version.
 */
export const quinielaGroups = pgTable(
  "QuinielaGroup",
  {
    id: text("id").primaryKey(),
    ceremonyId: text("ceremonyId").notNull(),
    ownerId: text("ownerId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("tokenHash").notNull(),
    tokenVersion: integer("tokenVersion").notNull().default(1),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("QuinielaGroup_tokenHash_key").on(table.tokenHash),
    index("QuinielaGroup_ownerId_idx").on(table.ownerId),
  ],
);

/** Members of a group, the owner included. */
export const quinielaGroupMembers = pgTable(
  "QuinielaGroupMember",
  {
    groupId: text("groupId")
      .notNull()
      .references(() => quinielaGroups.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joinedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.userId] }),
    index("QuinielaGroupMember_userId_idx").on(table.userId),
  ],
);

// ── Partidas de Extras (FIL-I52) ─────────────────────────────────────────
// The engine every competitive game shares: a round that is the same for everyone (the daily) and
// a partida per person. `juego` is a cartel id from `src/lib/juegos/core.ts` and `lens` the game's
// variant («imdb», «year»…); what a round or a partida holds is the game's own JSON. Nothing here
// writes to `Title`.

/** A round shared by every account: one per game, lens and Mexico City day, made by whoever opens it first. */
export const juegoRondas = pgTable(
  "JuegoRonda",
  {
    id: text("id").primaryKey(),
    juego: text("juego").notNull(),
    lens: text("lens").notNull(),
    /** `YYYY-MM-DD`, Mexico City. */
    day: text("day").notNull(),
    seed: text("seed").notNull(),
    /** The game's content, e.g. `{ sequence: [catalogId…] }` for Mayor o menor. */
    content: jsonb("content").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("JuegoRonda_juego_lens_day_key").on(table.juego, table.lens, table.day)],
);

/**
 * One game played by one person: a free streak («libre», as many as they want) or the daily
 * («diaria», one per person, game, lens and day). `content` holds what the server needs to judge
 * (it never reaches the client whole); `answers` is one entry per answer, in order.
 */
export const juegoPartidas = pgTable(
  "JuegoPartida",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    juego: text("juego").notNull(),
    mode: text("mode").notNull(),
    lens: text("lens").notNull(),
    /** The daily's day (`YYYY-MM-DD`, Mexico City); null for a free partida. */
    day: text("day"),
    rondaId: text("rondaId").references(() => juegoRondas.id, { onDelete: "cascade" }),
    content: jsonb("content").notNull(),
    answers: jsonb("answers").notNull().default([]),
    score: integer("score").notNull().default(0),
    startedAt: timestamp("startedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    finishedAt: timestamp("finishedAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    uniqueIndex("JuegoPartida_daily_key")
      .on(table.userId, table.juego, table.lens, table.day)
      .where(sql`"mode" = 'diaria'`),
    index("JuegoPartida_userId_juego_mode_idx").on(table.userId, table.juego, table.mode),
    index("JuegoPartida_juego_day_idx").on(table.juego, table.day),
    index("JuegoPartida_startedAt_idx").on(table.startedAt),
  ],
);

// ── Retos uno contra uno (FIL-I53) ───────────────────────────────────────
/**
 * A reto: one person plays a partida and sends exactly that content to another account (or, for
 * Mayor o menor only, to a link). Nobody plays live; the reto is open for 48 hours from `sentAt`
 * and an expired one simply stops being listed, with no penalty. `content` is the game's JSON both
 * sides play (it never reaches the client whole). FIL-I55 adds points on top of finished retos.
 */
export const juegoRetos = pgTable(
  "JuegoReto",
  {
    id: text("id").primaryKey(),
    juego: text("juego").notNull(),
    lens: text("lens").notNull(),
    seed: text("seed").notNull(),
    content: jsonb("content").notNull(),
    fromUserId: text("fromUserId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Null for a link reto (FIL-I53-4). */
    toUserId: text("toUserId").references(() => users.id, { onDelete: "cascade" }),
    fromPartidaId: text("fromPartidaId").references(() => juegoPartidas.id, { onDelete: "set null" }),
    toPartidaId: text("toPartidaId").references(() => juegoPartidas.id, { onDelete: "set null" }),
    /** sha256 of the link token (FIL-I53-4); the token itself is only in the link. */
    linkTokenHash: text("linkTokenHash"),
    /** What the person without an account answered on the link: `{ answers, score, finishedAt }`. Nothing personal. */
    linkResult: jsonb("linkResult"),
    /** `abierto` · `jugado` · `vencido` · `cancelado` (gustos when a person turns off their notes). */
    status: text("status").notNull().default("abierto"),
    /** The reto this one answers («Revancha»). */
    rematchOf: text("rematchOf"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    /** When the sender finished their side: from then on the other person sees it. Null while the sender plays. */
    sentAt: timestamp("sentAt", { precision: 3, mode: "date" }),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    finishedAt: timestamp("finishedAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    index("JuegoReto_toUserId_status_idx").on(table.toUserId, table.status),
    index("JuegoReto_fromUserId_toUserId_idx").on(table.fromUserId, table.toUserId),
    index("JuegoReto_createdAt_idx").on(table.createdAt),
    uniqueIndex("JuegoReto_linkTokenHash_key").on(table.linkTokenHash),
  ],
);

// ── Quiniela de estrenos (FIL-I55-1) ─────────────────────────────────────
/**
 * A release on the quiniela: one of the month's most awaited films from `CinemaRelease`, picked
 * once and kept. Forecasts close on `releaseDate` (Mexico City) and the Extras cron resolves it on
 * `resolveOn` (14 days later) from `Catalog.imdbRating`; without a rating it waits and retries.
 */
export const juegoEstrenos = pgTable(
  "JuegoEstreno",
  {
    catalogId: text("catalogId")
      .primaryKey()
      .references(() => catalog.id, { onDelete: "cascade" }),
    /** `YYYY-MM` of the release, Mexico City: the month whose quiniela it belongs to. */
    month: text("month").notNull(),
    /** `YYYY-MM-DD`: from this day on nobody can change a forecast. */
    releaseDate: text("releaseDate").notNull(),
    /** `YYYY-MM-DD`: the cron resolves it from this day on. */
    resolveOn: text("resolveOn").notNull(),
    /** The IMDb rating it got, in tenths (71 = 7.1). Null until resolved. */
    actual: integer("actual"),
    resolvedAt: timestamp("resolvedAt", { precision: 3, mode: "date" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("JuegoEstreno_month_idx").on(table.month), index("JuegoEstreno_resolveOn_idx").on(table.resolveOn)],
);

/** One person's forecast for one release, in tenths (74 = 7.4). Never written to `Title`. */
export const juegoPronosticos = pgTable(
  "JuegoPronostico",
  {
    id: text("id").primaryKey(),
    catalogId: text("catalogId")
      .notNull()
      .references(() => juegoEstrenos.catalogId, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    guess: integer("guess").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("JuegoPronostico_catalogId_userId_key").on(table.catalogId, table.userId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  titles: many(titles),
  lists: many(lists),
}));

export const catalogRelations = relations(catalog, ({ many, one }) => ({
  titles: many(titles),
  cinemaRelease: one(cinemaReleases, {
    fields: [catalog.id],
    references: [cinemaReleases.catalogId],
  }),
}));

export const cinemaReleasesRelations = relations(cinemaReleases, ({ one }) => ({
  catalog: one(catalog, { fields: [cinemaReleases.catalogId], references: [catalog.id] }),
}));

export const yearTopsRelations = relations(yearTops, ({ one }) => ({
  catalog: one(catalog, { fields: [yearTops.catalogId], references: [catalog.id] }),
}));

export const titlesRelations = relations(titles, ({ one }) => ({
  user: one(users, { fields: [titles.userId], references: [users.id] }),
  catalog: one(catalog, { fields: [titles.catalogId], references: [catalog.id] }),
}));

export const listsRelations = relations(lists, ({ one, many }) => ({
  user: one(users, { fields: [lists.userId], references: [users.id] }),
  items: many(listItems),
  members: many(listMembers),
}));

export const listItemsRelations = relations(listItems, ({ one }) => ({
  list: one(lists, { fields: [listItems.listId], references: [lists.id] }),
  catalog: one(catalog, { fields: [listItems.catalogId], references: [catalog.id] }),
  addedBy: one(users, { fields: [listItems.addedByUserId], references: [users.id] }),
}));

export const listMembersRelations = relations(listMembers, ({ one }) => ({
  list: one(lists, { fields: [listMembers.listId], references: [lists.id] }),
  user: one(users, { fields: [listMembers.userId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type CatalogRow = typeof catalog.$inferSelect;
/** The personal row as stored. */
export type UserTitle = typeof titles.$inferSelect;
/** What `Catalog` contributes to a flattened title. */
export type CatalogFields = Omit<CatalogRow, "id" | "createdAt" | "updatedAt">;
/**
 * What the app works with: the personal row with its shared catalog spread on
 * top (see `flattenTitle`). Components never see the two tables separately.
 */
export type Title = UserTitle & CatalogFields & { catalogId: string };
export type List = typeof lists.$inferSelect;
export type ListItem = typeof listItems.$inferSelect;
export type ListMemberRow = typeof listMembers.$inferSelect;
export type ListInviteRow = typeof listInvites.$inferSelect;
export type ListJoinRequestRow = typeof listJoinRequests.$inferSelect;
export type TonightPickRow = typeof tonightPicks.$inferSelect;
export type PickEventRow = typeof pickEvents.$inferSelect;
export type TonightRecoRow = typeof tonightRecos.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type PlatformAlertRow = typeof platformAlerts.$inferSelect;
export type CinemaReleaseRow = typeof cinemaReleases.$inferSelect;
export type YearTopRow = typeof yearTops.$inferSelect;
export type ServiceChartRow = typeof serviceCharts.$inferSelect;
export type CinemaAlertRow = typeof cinemaAlerts.$inferSelect;
export type SavedViewRow = typeof savedViews.$inferSelect;

export type ListItemWithTitleRelations = typeof listItems.$inferSelect & {
  title: Title;
};

export type TitleWithRelations = Title & {
  listItems: (typeof listItems.$inferSelect & { list: List })[];
};
export type McpOAuthClientRow = typeof mcpOAuthClients.$inferSelect;
export type McpOAuthAuthorizationCodeRow = typeof mcpOAuthAuthorizationCodes.$inferSelect;
export type McpOAuthGrantRow = typeof mcpOAuthGrants.$inferSelect;
export type McpPersonalTokenRow = typeof mcpPersonalTokens.$inferSelect;
export type McpToolCallRow = typeof mcpToolCalls.$inferSelect;

/**
 * FIL-I68 «Ver juntos»: a room for two people. The invite token is one use and expires after
 * 48 hours; only its sha256 is stored. Guests without an account vote through `guestKey`.
 */
export const verJuntosRooms = pgTable(
  "VerJuntosRoom",
  {
    id: text("id").primaryKey(),
    hostUserId: text("hostUserId").references(() => users.id, { onDelete: "set null" }),
    guestUserId: text("guestUserId").references(() => users.id, { onDelete: "set null" }),
    /** Cookie key of a guest who has no account. */
    guestKey: text("guestKey"),
    tokenHash: text("tokenHash").notNull(),
    /** FIL-IDEA46 · the room's link token, kept so the room screen can show the link again. Null on rooms made before it. */
    token: text("token"),
    round: integer("round").notNull().default(1),
    /** FIL-IDEA58 · most people the room holds: 2 for rooms made before groups, up to 6 for a group room. */
    capacity: integer("capacity").notNull().default(2),
    joinedAt: timestamp("joinedAt", { precision: 3, mode: "date" }),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("VerJuntosRoom_tokenHash_key").on(table.tokenHash),
    index("VerJuntosRoom_hostUserId_idx").on(table.hostUserId),
    index("VerJuntosRoom_expiresAt_idx").on(table.expiresAt),
  ],
);

/**
 * FIL-IDEA58 · «Ver juntos» for 3 to 6 people: one row per person in a room. `voter` is the key their
 * votes are saved under in `VerJuntosVote` («host» and «guest» for the two people of rooms made before
 * groups, the member id for everyone else). A person has an account (`userId`) or a cookie key
 * (`guestKey`) and always a display name; only counts of their votes are ever shown to the others.
 */
export const verJuntosMembers = pgTable(
  "VerJuntosMember",
  {
    id: text("id").primaryKey(),
    roomId: text("roomId")
      .notNull()
      .references(() => verJuntosRooms.id, { onDelete: "cascade" }),
    voter: text("voter").notNull(),
    userId: text("userId").references(() => users.id, { onDelete: "set null" }),
    guestKey: text("guestKey"),
    name: text("name").notNull(),
    /** Last round this person finished; null while they have not finished any. */
    finishedRound: integer("finishedRound"),
    joinedAt: timestamp("joinedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("VerJuntosMember_room_voter_key").on(table.roomId, table.voter),
    index("VerJuntosMember_roomId_idx").on(table.roomId),
    index("VerJuntosMember_userId_idx").on(table.userId),
  ],
);

/** The fixed deck of a room: same cards, same order for both people. */
export const verJuntosCards = pgTable(
  "VerJuntosCard",
  {
    id: text("id").primaryKey(),
    roomId: text("roomId")
      .notNull()
      .references(() => verJuntosRooms.id, { onDelete: "cascade" }),
    catalogId: text("catalogId").notNull(),
    round: integer("round").notNull().default(1),
    position: integer("position").notNull(),
    /** «ambos» (in both Quiero ver) or «plataformas» (new on both platforms). */
    source: text("source").notNull(),
  },
  (table) => [
    uniqueIndex("VerJuntosCard_room_round_position_key").on(table.roomId, table.round, table.position),
    index("VerJuntosCard_roomId_idx").on(table.roomId),
  ],
);

/** One yes/no. `voter` is «host» or «guest»; never shown to the other person. */
export const verJuntosVotes = pgTable(
  "VerJuntosVote",
  {
    cardId: text("cardId")
      .notNull()
      .references(() => verJuntosCards.id, { onDelete: "cascade" }),
    voter: text("voter").notNull(),
    yes: boolean("yes").notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.cardId, table.voter] })],
);

/**
 * FIL-I72-3 · «¿Quién tiene más películas?» (Mayor o menor en grupo): how many released movies an
 * actor has been in, counted once from TMDB (`personRoleFilms`) and kept so a partida never waits on
 * TMDB for people it already knows. Refreshed after `ACTOR_STALE_DAYS`.
 */
export const grupoActors = pgTable("GrupoActor", {
  tmdbId: integer("tmdbId").primaryKey(),
  name: text("name").notNull(),
  profilePath: text("profilePath"),
  movieCount: integer("movieCount").notNull(),
  fetchedAt: timestamp("fetchedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
});

/**
 * FIL-IDEA42 · what each platform carries in Mexico, included in the subscription (TMDB discover,
 * `with_watch_providers` + `watch_region=MX` + `with_watch_monetization_types=flatrate`), one row
 * per title per platform per crawl day. A title here today and absent on the last complete day is an
 * arrival. Only the last complete day and the day being crawled are needed; older days are pruned.
 */
export const platformCatalogDays = pgTable(
  "PlatformCatalogDay",
  {
    /** Crawl day, `YYYY-MM-DD` in Mexico City time. */
    day: date("day", { mode: "string" }).notNull(),
    /** TMDB watch provider id (`STREAMING_PLATFORM_TMDB`), e.g. 8 for Netflix. */
    providerId: integer("providerId").notNull(),
    kind: titleKindEnum("kind").notNull(),
    tmdbId: integer("tmdbId").notNull(),
    /** The Catalog row once the title is in Filmia; null until the crawl adds it. */
    catalogId: text("catalogId").references(() => catalog.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.providerId, table.kind, table.tmdbId] }),
    index("PlatformCatalogDay_providerId_day_idx").on(table.providerId, table.day),
  ],
);

/**
 * FIL-IDEA42 · how one day's crawl went (`CrawlStatus`), read by the /admin card. The crawl runs in
 * slices under Vercel's time limit: `cursor` says where the next call goes on.
 */
export const platformCrawlRuns = pgTable("PlatformCrawlRun", {
  /** Crawl day, `YYYY-MM-DD` in Mexico City time. */
  day: date("day", { mode: "string" }).primaryKey(),
  status: text("status").$type<CrawlStatus>().notNull().default("running"),
  /** `{ providerId, kind, page }` of the next page to fetch; null once every platform is walked. */
  cursor: jsonb("cursor"),
  pagesFetched: integer("pagesFetched").notNull().default(0),
  titlesSeen: integer("titlesSeen").notNull().default(0),
  /** Titles stamped as arrivals (origin `recorrido`) by this day's crawl. */
  arrivals: integer("arrivals").notNull().default(0),
  /** Titles this crawl added to Catalog because nobody had saved them yet. */
  catalogAdded: integer("catalogAdded").notNull().default(0),
  error: text("error"),
  startedAt: timestamp("startedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  finishedAt: timestamp("finishedAt", { precision: 3, mode: "date" }),
});

/**
 * FIL-IDEA45 · «Listas de Filmia»: lists Filmia publishes for everyone, with no personal owner.
 * `source` DIJO needs `saidBy`, `sourceName` and `sourceUrl` (the person said it, here is where);
 * SELECCION is Filmia's own pick. A list is a draft until `publishedAt` is set in /admin.
 */
export const filmiaLists = pgTable(
  "FilmiaList",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    source: filmiaListSourceEnum("source").notNull(),
    /** DIJO only: who said it, shown as initials, never a photo. */
    saidBy: text("saidBy"),
    sourceName: text("sourceName"),
    sourceUrl: text("sourceUrl"),
    /** Optional year the list is about («Las favoritas de 2026 de …»). */
    year: integer("year"),
    /** Null while it is a draft; set when the admin publishes it. */
    publishedAt: timestamp("publishedAt", { precision: 3, mode: "date" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("FilmiaList_slug_key").on(table.slug),
    index("FilmiaList_publishedAt_idx").on(table.publishedAt),
  ],
);

/** A title in a Filmia list, keyed by the shared Catalog row. `pending`: a draft title still «por confirmar». */
export const filmiaListItems = pgTable(
  "FilmiaListItem",
  {
    listId: text("listId")
      .notNull()
      .references(() => filmiaLists.id, { onDelete: "cascade" }),
    catalogId: text("catalogId")
      .notNull()
      .references(() => catalog.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    note: text("note"),
    pending: boolean("pending").notNull().default(false),
    addedAt: timestamp("addedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.listId, table.catalogId] }),
    index("FilmiaListItem_listId_position_idx").on(table.listId, table.position),
    index("FilmiaListItem_catalogId_idx").on(table.catalogId),
  ],
);

/** Who follows a Filmia list. Items added after `seenAt` are the list's «Nuevos títulos». */
export const filmiaListFollows = pgTable(
  "FilmiaListFollow",
  {
    listId: text("listId")
      .notNull()
      .references(() => filmiaLists.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followedAt: timestamp("followedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    seenAt: timestamp("seenAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.listId, table.userId] }),
    index("FilmiaListFollow_userId_idx").on(table.userId),
  ],
);

export const filmiaListsRelations = relations(filmiaLists, ({ many }) => ({
  items: many(filmiaListItems),
  follows: many(filmiaListFollows),
}));

export const filmiaListItemsRelations = relations(filmiaListItems, ({ one }) => ({
  list: one(filmiaLists, { fields: [filmiaListItems.listId], references: [filmiaLists.id] }),
  catalog: one(catalog, { fields: [filmiaListItems.catalogId], references: [catalog.id] }),
}));

export const filmiaListFollowsRelations = relations(filmiaListFollows, ({ one }) => ({
  list: one(filmiaLists, { fields: [filmiaListFollows.listId], references: [filmiaLists.id] }),
  user: one(users, { fields: [filmiaListFollows.userId], references: [users.id] }),
}));

export type FilmiaList = typeof filmiaLists.$inferSelect;
export type FilmiaListItem = typeof filmiaListItems.$inferSelect;

/**
 * FIL-IDEA44 · «Tu historial al entrar a Buscar»: the last fichas a person opened, any ficha,
 * also one of a title that is not in their library (so it keys on TMDB, not on Catalog, and keeps
 * the name and poster it showed). One row per title: opening it again moves `openedAt`. Trimmed
 * to the latest `HISTORY_KEEP` per user on write (`src/lib/history`).
 */
export const openedFichas = pgTable(
  "OpenedFicha",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: titleKindEnum("kind").notNull(),
    tmdbId: integer("tmdbId").notNull(),
    name: text("name").notNull(),
    posterPath: text("posterPath"),
    year: integer("year"),
    openedAt: timestamp("openedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.kind, table.tmdbId] }),
    index("OpenedFicha_userId_openedAt_idx").on(table.userId, table.openedAt),
  ],
);

/**
 * FIL-IDEA44 · the last people whose page a person opened, with the role they were opened as
 * (`director`, `reparto`, `fotografia`…) and the label shown under the face («Dirección»,
 * «Actriz»…). One row per person; trimmed like `OpenedFicha`.
 */
export const openedPeople = pgTable(
  "OpenedPerson",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tmdbPersonId: integer("tmdbPersonId").notNull(),
    name: text("name").notNull(),
    profilePath: text("profilePath"),
    role: text("role").notNull(),
    roleLabel: text("roleLabel"),
    openedAt: timestamp("openedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.tmdbPersonId] }),
    index("OpenedPerson_userId_openedAt_idx").on(table.userId, table.openedAt),
  ],
);

/**
 * FIL-107 · the game room («la sala»): one screen everybody looks at and a phone per person. The
 * organizer has an account; the people who play come in with the code and a name, without one.
 * `estado` is the state of the game being played, exactly as its module left it
 * (`src/lib/juegos/sala/contrato.ts`); every change bumps `version`, and a write made from an
 * older version is refused, so two phones answering at once never lose one answer.
 */
export const juegoSalas = pgTable(
  "JuegoSala",
  {
    id: text("id").primaryKey(),
    /** Four letters people type to come in («PUMA»); free again once the room is deleted. */
    clave: text("clave").notNull(),
    hostUserId: text("hostUserId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** «sala» (people coming in), «menu» (choosing a game) or «juego» (a partida). */
    fase: text("fase").notNull().default("sala"),
    juego: text("juego"),
    estado: jsonb("estado"),
    version: integer("version").notNull().default(0),
    /** Seat ids in the current partida; whoever came in later waits for the next one. */
    jugadores: jsonb("jugadores").notNull().default([]),
    /** Content ids the room already used, so another partida deals others. */
    vistos: jsonb("vistos").notNull().default([]),
    partidas: integer("partidas").notNull().default(0),
    expiresAt: timestamp("expiresAt", { precision: 3, mode: "date" }).notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("JuegoSala_clave_key").on(table.clave),
    index("JuegoSala_hostUserId_idx").on(table.hostUserId),
    index("JuegoSala_expiresAt_idx").on(table.expiresAt),
  ],
);

/**
 * FIL-107 · a person in a game room. The phone keeps a random token and the table only its sha256;
 * every answer comes with the token. `seat` is their place (it gives the color) and `critter` their
 * monstruito. `leftAt`: they left in the middle of a partida, so their points stay on the board.
 */
export const juegoSalaButacas = pgTable(
  "JuegoSalaButaca",
  {
    id: text("id").primaryKey(),
    salaId: text("salaId")
      .notNull()
      .references(() => juegoSalas.id, { onDelete: "cascade" }),
    tokenHash: text("tokenHash").notNull(),
    nombre: text("nombre").notNull(),
    critter: integer("critter").notNull(),
    seat: integer("seat").notNull(),
    /** Set when the person came in signed in; the organizer's own seat carries the advance button. */
    userId: text("userId").references(() => users.id, { onDelete: "set null" }),
    joinedAt: timestamp("joinedAt", { precision: 3, mode: "date" }).notNull().defaultNow(),
    leftAt: timestamp("leftAt", { precision: 3, mode: "date" }),
  },
  (table) => [
    uniqueIndex("JuegoSalaButaca_sala_seat_key").on(table.salaId, table.seat),
    uniqueIndex("JuegoSalaButaca_tokenHash_key").on(table.tokenHash),
  ],
);

export type JuegoSalaRow = typeof juegoSalas.$inferSelect;
export type JuegoSalaButacaRow = typeof juegoSalaButacas.$inferSelect;
