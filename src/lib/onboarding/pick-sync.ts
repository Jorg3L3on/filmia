/**
 * Keeps what the account holds equal to what the screen shows while someone taps faster than the
 * network (FIL-144). One save at a time: each one starts from what the previous one really left
 * (its row id included), and taps made meanwhile are folded into the next one. Outside React's
 * transitions on purpose, so a slow save never holds a step change.
 */
export type PickSyncOptions<T> = {
  saved: T;
  same: (left: T, right: T) => boolean;
  /** Take the account from `saved` to `wanted`; answers what is saved now. Throws when it is not. */
  send: (saved: T, wanted: T) => Promise<T>;
  /** `settled`: nothing newer is waiting. */
  onSaved?: (saved: T, settled: boolean, before: T) => void;
  /** Not saved: the screen goes back to `saved`. */
  onFailed: (saved: T, caught: unknown, wanted: T) => void;
  onBusy?: (busy: boolean) => void;
};

export type PickSync<T> = {
  want: (next: T) => void;
  wanted: () => T;
  /** What the account already holds, read later than the first render. */
  start: (saved: T) => void;
  /** Resolves when nothing is on its way. */
  idle: () => Promise<void>;
};

export const createPickSync = <T>(options: PickSyncOptions<T>): PickSync<T> => {
  const { same, send, onSaved, onFailed, onBusy } = options;
  let saved = options.saved;
  let wanted = options.saved;
  let running: Promise<void> | null = null;

  const run = async () => {
    // Never settles before `running` is set, whatever `send` does.
    await null;
    onBusy?.(true);
    while (!same(saved, wanted)) {
      const target = wanted;
      const before = saved;
      try {
        saved = await send(before, target);
        // The answer brings the row id: the same pick without it is an older copy.
        if (same(saved, wanted)) {
          wanted = saved;
        }
        onSaved?.(saved, same(saved, wanted), before);
      } catch (caught) {
        wanted = saved;
        onFailed(saved, caught, target);
      }
    }
    running = null;
    onBusy?.(false);
  };

  return {
    want: (next) => {
      wanted = next;
      running ??= run();
    },
    wanted: () => wanted,
    start: (next) => {
      saved = next;
      wanted = next;
    },
    idle: async () => {
      while (running) {
        await running;
      }
    },
  };
};
