/**
 * What a control shows while its saves travel (FIL-122), without React: the last value the
 * server confirmed plus the saves on their way, newest last.
 */

type SaveOutcome = { ok: true } | { ok: false; caught: unknown };

export type Save<T> = {
  /** Grows with every save of the tab, so «newer» also holds between two mounts. */
  id: number;
  next: T;
  /** Which control started it: that one waits, the rest stay free. */
  tag: string | null;
  settled: Promise<SaveOutcome>;
};

export type SavesState<T> = {
  serverSeen: T;
  confirmed: T;
  /** Id of the newest save that got through; an older one never overrides it. */
  confirmedBy: number;
  inFlight: readonly Save<T>[];
};

export const initialSaves = <T,>(serverValue: T, inFlight: readonly Save<T>[] = []): SavesState<T> => ({
  serverSeen: serverValue,
  confirmed: serverValue,
  confirmedBy: 0,
  inFlight,
});

export const shownValue = <T,>({ confirmed, confirmedBy, inFlight }: SavesState<T>): T => {
  const newest = inFlight.at(-1);
  return newest && newest.id > confirmedBy ? newest.next : confirmed;
};

/** The page brought another value: it is the truth under whatever is still on its way. */
export const serverSent = <T,>(state: SavesState<T>, serverValue: T): SavesState<T> => ({
  ...state,
  serverSeen: serverValue,
  confirmed: serverValue,
});

export const saveStarted = <T,>(state: SavesState<T>, save: Save<T>): SavesState<T> => ({
  ...state,
  inFlight: [...state.inFlight, save],
});

/** Saved: its value stays put until the page catches up. Failed: back to the last confirmed one. */
export const saveSettled = <T,>(state: SavesState<T>, save: Save<T>, ok: boolean): SavesState<T> => ({
  ...state,
  ...(ok && save.id > state.confirmedBy ? { confirmed: save.next, confirmedBy: save.id } : null),
  inFlight: state.inFlight.filter((item) => item.id !== save.id),
});

let lastId = 0;
/** Saves whose person may leave and come back before the answer, by control. Empty on the server. */
const unfinished = new Map<string, readonly Save<unknown>[]>();

export const unfinishedSaves = <T,>(key: string | undefined) =>
  ((key && unfinished.get(key)) || []) as readonly Save<T>[];

/** Sends the save now. With a `key`, a control mounted again before the answer finds it here. */
export const sendSave = <T,>(
  next: T,
  action: () => Promise<unknown>,
  { key, tag = null }: { key?: string; tag?: string | null } = {},
): Save<T> => {
  const id = ++lastId;
  const settled = (async (): Promise<SaveOutcome> => {
    try {
      await action();
      return { ok: true };
    } catch (caught) {
      return { ok: false, caught };
    } finally {
      if (key) {
        const rest = unfinishedSaves(key).filter((item) => item.id !== id);
        if (rest.length > 0) unfinished.set(key, rest);
        else unfinished.delete(key);
      }
    }
  })();
  const save: Save<T> = { id, next, tag, settled };
  if (key) {
    unfinished.set(key, [...unfinishedSaves(key), save]);
  }
  return save;
};

/**
 * For an action that sends the whole value: one save at a time, and the taps made meanwhile
 * become a single last one. Two never overlap, so an old value cannot land after a new one.
 * A save that fails with a newer one waiting takes that one's result: its value includes it.
 */
export const latestOnly = <A,>(save: (value: A) => Promise<unknown>) => {
  let running: Promise<unknown> | null = null;
  let waiting: Promise<unknown> | null = null;
  let latest: A;

  const start = (value: A) => {
    const current = (async () => save(value))().finally(() => {
      running = null;
    });
    running = current;
    return current.catch((caught: unknown) => {
      if (waiting) return waiting;
      throw caught;
    });
  };

  return (value: A): Promise<unknown> => {
    latest = value;
    if (waiting) return waiting;
    if (!running) return start(value);
    const next = () => {
      waiting = null;
      return start(latest);
    };
    waiting = running.then(next, next);
    return waiting;
  };
};
