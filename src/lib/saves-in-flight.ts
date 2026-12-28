import { headerOf } from "@/lib/connection-watch";

/**
 * A save (Server Action) whose page goes away — a reload, the browser's back across page loads,
 * the tab closing — is cancelled by the browser, and nobody hears about it. `keepalive` asks the
 * browser to finish sending it anyway (FIL-134).
 *
 * Browsers refuse a keepalive request once the bodies in flight add up to 64 KiB, and a refused
 * one is a lost save, so only small bodies ask for it, within a budget well under that. A larger
 * one (a photo) goes out as before.
 */
export const KEEPALIVE_BUDGET = 32 * 1024;
/** Boundary and headers around each field of a multipart body, rounded up. */
const FIELD_OVERHEAD = 256;

const bytes = (text: string) => new TextEncoder().encode(text).length;

/** Size of a body we can measure without reading it; null when we cannot (files, streams). */
export const bodySize = (body: BodyInit | null | undefined): number | null => {
  if (body == null) {
    return 0;
  }
  if (typeof body === "string") {
    return bytes(body);
  }
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    let total = FIELD_OVERHEAD;
    for (const [name, value] of body.entries()) {
      if (typeof value !== "string") {
        return null;
      }
      total += bytes(name) + bytes(value) + FIELD_OVERHEAD;
    }
    return total;
  }
  return null;
};

let saves = 0;
let keptBytes = 0;
/** Stops waiting for each kept save's answer; the request itself goes on. */
const waiters = new Set<() => void>();
let leaving = false;

/** What a save's caller hears when the page left before the answer. */
export class PageLeftError extends Error {
  constructor() {
    super("La página se cerró antes de recibir la respuesta.");
    this.name = "PageLeftError";
  }
}

/** True while some save has not been answered yet. */
export const hasSavesInFlight = () => saves > 0;

export const keepSavesAlive =
  (original: typeof fetch): typeof fetch =>
  async (input, init) => {
    if (!headerOf(input, init, "next-action")) {
      return original(input, init);
    }
    const size = init ? bodySize(init.body) : null;
    const kept = size != null && keptBytes + size <= KEEPALIVE_BUDGET ? size : null;
    saves += 1;
    keptBytes += kept ?? 0;
    const answer = original(input, kept == null ? init : { ...init, keepalive: true }).finally(() => {
      saves -= 1;
      keptBytes -= kept ?? 0;
    });
    if (kept == null) {
      return answer;
    }
    let stopWaiting = () => {};
    const left = new Promise<never>((_resolve, reject) => {
      stopWaiting = () => reject(new PageLeftError());
    });
    if (leaving) {
      stopWaiting();
    }
    waiters.add(stopWaiting);
    try {
      return await Promise.race([answer, left]);
    } finally {
      waiters.delete(stopWaiting);
    }
  };

/**
 * Next sends Server Actions one at a time: a save made while another travels has not left the
 * phone, and dies with the page (FIL-135). When the page goes away, the saves on their way stop
 * being waited for, so Next hands over the next one, which leaves at once with `keepalive`, and
 * so on until none is left. All of it runs in the microtasks after `pagehide`, before the page
 * is gone. `done` ends it, for a page that stays after all.
 */
export const sendWaitingSaves = (): { sentEarly: boolean; done: () => void } => {
  const sentEarly = waiters.size > 0;
  leaving = true;
  for (const stopWaiting of [...waiters]) {
    stopWaiting();
  }
  return {
    sentEarly,
    done: () => {
      leaving = false;
    },
  };
};

/** The page's own events. A page brought back whole by the browser reloads: its answers were dropped. */
export const watchPageLeaving = (page: Window) => {
  let droppedAnswers = false;
  page.addEventListener("pagehide", () => {
    const { sentEarly, done } = sendWaitingSaves();
    droppedAnswers ||= sentEarly;
    page.setTimeout(done, 0);
  });
  page.addEventListener("pageshow", (event) => {
    if (event.persisted && droppedAnswers) {
      page.location.reload();
    }
  });
};
