import { DIALS } from "@/lib/sesion/engine";
import { parseTitleKey } from "@/lib/sesion/payload";
import type { TitleKind } from "@/db/enums";

/**
 * FIL-I65-5 · what a Para ti session records: kinds, a dial and a side, a title and its place.
 * Everything else the page sends is dropped here, so free text never reaches the table (a typed
 * request is recorded as «typed», never its words). Pure.
 */

export const SESSION_EVENT_KINDS = ["bet_shown", "answer", "skip", "undo", "reaction", "typed", "chosen", "opened_platform"] as const;
export type SessionEventKind = (typeof SESSION_EVENT_KINDS)[number];

export const SIDES = ["high", "low", "more", "less"] as const;
export const MAX_EVENTS_PER_CALL = 40;
export const SESSION_ID = /^[a-z0-9]{8,32}$/;

export type SessionEventInput = { kind: SessionEventKind; dial?: string; side?: string; key?: string; position?: number };

export type CleanEvent = {
  kind: SessionEventKind;
  dial: string | null;
  side: (typeof SIDES)[number] | null;
  title: { kind: TitleKind; tmdbId: number } | null;
  position: number | null;
};

const DIAL_KEYS = new Set(DIALS.map((dial) => dial.key));

export const cleanEvents = (raw: unknown): CleanEvent[] => {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_EVENTS_PER_CALL).flatMap((item): CleanEvent[] => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    if (!(SESSION_EVENT_KINDS as readonly unknown[]).includes(record.kind)) return [];
    const dial = typeof record.dial === "string" && DIAL_KEYS.has(record.dial) ? record.dial : null;
    const side = (SIDES as readonly unknown[]).includes(record.side) ? (record.side as CleanEvent["side"]) : null;
    const position =
      typeof record.position === "number" && Number.isInteger(record.position) && record.position >= 0 && record.position < 100_000 ? record.position : null;
    return [{ kind: record.kind as SessionEventKind, dial, side, title: parseTitleKey(record.key), position }];
  });
};
