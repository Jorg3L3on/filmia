/**
 * The database's enum values, with no Drizzle or driver import (FIL-54): client components import
 * `Platform`, `TitleKind` and friends from here, never from `@/db`, whose barrel holds the
 * database client and reads `DATABASE_URL`. `schema.ts` builds its `pgEnum`s from these lists.
 */

export const TITLE_KIND_VALUES = ["MOVIE", "SERIES"] as const;
export const SERIES_STATUS_VALUES = ["WATCHING", "FINISHED", "DROPPED"] as const;
export const PLATFORM_VALUES = [
  "NETFLIX",
  "PRIME",
  "MAX",
  "DISNEY",
  "CLARO",
  "APPLE",
  "MUBI",
  "PARAMOUNT",
  "CRUNCHYROLL",
  "VIX",
  "PLUTO",
  "AMCPLUS",
  "CURIOSITY",
  "LIONSGATE",
] as const;
export const LIST_KIND_VALUES = ["COLLECTION", "WATCHLIST", "YEAR_TOP"] as const;
/** A member's role on a shared list. The owner is `List.userId`, never a member row. */
export const LIST_ROLE_VALUES = ["EDITOR", "VIEWER"] as const;
export const LIST_INVITE_KIND_VALUES = ["PERSONAL", "GROUP"] as const;
export const LIST_JOIN_REQUEST_STATUS_VALUES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;

const enumObject = <T extends string>(values: readonly T[]) =>
  Object.fromEntries(values.map((value) => [value, value])) as { [K in T]: K };

export type TitleKind = (typeof TITLE_KIND_VALUES)[number];
export const TitleKind = enumObject(TITLE_KIND_VALUES);

export type SeriesStatus = (typeof SERIES_STATUS_VALUES)[number];
export const SeriesStatus = enumObject(SERIES_STATUS_VALUES);

export type Platform = (typeof PLATFORM_VALUES)[number];
export const Platform = enumObject(PLATFORM_VALUES);

export type ListKind = (typeof LIST_KIND_VALUES)[number];
export const ListKind = enumObject(LIST_KIND_VALUES);

export type ListRole = (typeof LIST_ROLE_VALUES)[number];
export const ListRole = enumObject(LIST_ROLE_VALUES);

export type ListInviteKind = (typeof LIST_INVITE_KIND_VALUES)[number];
export const ListInviteKind = enumObject(LIST_INVITE_KIND_VALUES);

export type ListJoinRequestStatus = (typeof LIST_JOIN_REQUEST_STATUS_VALUES)[number];
export const ListJoinRequestStatus = enumObject(LIST_JOIN_REQUEST_STATUS_VALUES);
/**
 * FIL-IDEA45 · where a Filmia list comes from: «lo dijo» a named person (with source and link) or
 * a «selección de Filmia». Never shown as these codes.
 */
export const FILMIA_LIST_SOURCE_VALUES = ["DIJO", "SELECCION"] as const;
