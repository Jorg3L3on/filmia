/**
 * What someone wrote in a form that could not be saved, kept in this tab while they sign in again
 * (FIL-144). Only for plain text of the form itself: never a password, never anything personal.
 */
type Draft = Record<string, string>;

const MAX_AGE_MS = 60 * 60 * 1000;
const keyOf = (form: string) => `filmia:borrador:${form}`;

const store = () => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

export const keepDraft = (form: string, values: Draft, now = Date.now()) => {
  try {
    store()?.setItem(keyOf(form), JSON.stringify({ at: now, values }));
  } catch {
    // Private mode or a full store: the text stays on screen, as before.
  }
};

export const dropDraft = (form: string) => {
  try {
    store()?.removeItem(keyOf(form));
  } catch {
    // Nothing to drop.
  }
};

/** The kept text, left where it is. */
export const readDraft = (form: string, now = Date.now()): Draft | null => {
  try {
    const raw = store()?.getItem(keyOf(form));
    if (!raw) {
      return null;
    }
    const draft = JSON.parse(raw) as { at?: unknown; values?: unknown };
    if (typeof draft.at !== "number" || now - draft.at > MAX_AGE_MS || !draft.values || typeof draft.values !== "object") {
      return null;
    }
    return Object.fromEntries(Object.entries(draft.values).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    return null;
  }
};

/** The kept text, once: reading it takes it away. */
export const takeDraft = (form: string, now = Date.now()): Draft | null => {
  const draft = readDraft(form, now);
  dropDraft(form);
  return draft;
};
