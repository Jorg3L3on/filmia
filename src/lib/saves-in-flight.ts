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
    try {
      return await original(input, kept == null ? init : { ...init, keepalive: true });
    } finally {
      saves -= 1;
      keptBytes -= kept ?? 0;
    }
  };
