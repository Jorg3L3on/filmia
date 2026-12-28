import { QUEUE_NOTE_MAX } from "@/lib/text-limits";

/** Where a film stood in Quiero ver, and its note: what «Deshacer» needs to put it back as it was. */
export type QueuePlace = { position: number; queueNote: string | null };

/** The browser sends the place back, so it is read with care: anything odd is no place at all. */
export const parseQueuePlace = (value: unknown): QueuePlace | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { position, queueNote } = value as Record<string, unknown>;
  if (typeof position !== "number" || !Number.isInteger(position) || position < 0 || position > 100_000) {
    return null;
  }
  const note = typeof queueNote === "string" ? queueNote.trim().slice(0, QUEUE_NOTE_MAX) : "";
  return { position, queueNote: note || null };
};
