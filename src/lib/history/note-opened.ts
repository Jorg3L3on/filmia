import type { OpenedFichaInput } from "@/lib/history/fichas";
import type { OpenedPersonInput } from "@/lib/history/people";

export type OpenedNote = { ficha: { titleId: string } | OpenedFichaInput } | { person: OpenedPersonInput };

export const OPENED_NOTE_PATH = "/api/historial";

/**
 * Tells the account which ficha or person was opened. A plain request, not a Server Action: Next
 * sends those one at a time, and this note went ahead of the first save of every ficha, which
 * waited for it (FIL-135). History is a nicety: nobody waits for it and a failure says nothing.
 */
export const noteOpened = (note: OpenedNote) => {
  void fetch(OPENED_NOTE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(note),
    keepalive: true,
  }).catch(() => undefined);
};
