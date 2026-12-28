import { createHash } from "node:crypto";
import { checkRateLimit, clientIp, RATE_LIMIT_MESSAGE, RATE_LIMITS, type RateLimitStore } from "@/lib/rate-limit";
import { RETO_LINK_PREFIX } from "@/lib/juegos/retos/core";

/**
 * The public reto link's door (FIL-I53-4): every page open of `/reto/<token>` counts against the
 * IP; past the limit the proxy answers 429 before the page runs. Server Function POSTs (the answers)
 * are not counted here: they need a valid token, which nobody can guess.
 *
 * An unknown or expired token is answered 404 here too: the app's root `loading.tsx` makes a page
 * stream as 200 before `notFound()` runs, so a real 404 has to come before the page (Next docs).
 */

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** Whether a token opens a live link reto: its hash is stored, not cancelled, inside its 48 hours. */
export type RetoLinkLookup = (tokenHash: string, now: Date) => Promise<boolean>;

const NOT_FOUND_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Reto no disponible · Filmia</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;background:radial-gradient(130% 60% at 50% 0,#2b3b55,#0e1114 72%) #0e1114;color:#f0f2f4;font-family:-apple-system,"SF Pro Display",system-ui,sans-serif;text-align:center;-webkit-font-smoothing:antialiased}svg{display:block;width:148px;height:148px;margin:0 auto 14px}h1{margin:0 0 10px;font-size:30px;line-height:1.08;letter-spacing:-.03em;font-weight:700;text-wrap:balance}p{margin:0 0 26px;font-size:17px;line-height:1.4;color:#c4cad1}a{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 28px;border-radius:999px;background:rgb(255 255 255/.16);box-shadow:inset 0 1px 1px rgb(255 255 255/.6),inset 0 0 0 1px rgb(255 255 255/.22);color:#fff;font-size:17px;font-weight:600;text-decoration:none}a:focus-visible{outline:3px solid #fff;outline-offset:3px}</style></head><body><main><svg viewBox="0 0 120 120" aria-hidden="true"><path d="M20 104V58a40 40 0 0 1 80 0v46l-13-9-14 9-13-9-13 9-14-9z" fill="#8fa9cf"/><circle cx="46" cy="58" r="11" fill="#fff"/><circle cx="74" cy="58" r="11" fill="#fff"/><circle cx="48" cy="62" r="5" fill="#14181d"/><circle cx="72" cy="62" r="5" fill="#14181d"/><path d="M50 84q10-8 20 0" fill="none" stroke="#14181d" stroke-width="4" stroke-linecap="round"/></svg><h1>Este reto ya no está disponible</h1><p>Los retos por enlace duran 48 horas.</p><a href="/">Ir a Filmia</a></main></body></html>`;

export const isRetoLinkOpen = (pathname: string, method: string) =>
  method === "GET" && pathname.startsWith(`${RETO_LINK_PREFIX}/`);

export const retoLinkGate = async (
  request: Request,
  store: RateLimitStore,
  lookup: RetoLinkLookup | null,
  now = new Date(),
): Promise<Response | null> => {
  const { pathname } = new URL(request.url);
  if (!isRetoLinkOpen(pathname, request.method)) return null;
  let check;
  try {
    check = await checkRateLimit(store, [{ rule: RATE_LIMITS.retoLinkIp, subject: clientIp(request.headers) }], now);
  } catch (error) {
    // Fail open: the page itself still needs a valid token.
    console.error("[rate-limit] reto link store unavailable", error);
    return null;
  }
  if (!check.ok) {
    return new Response(RATE_LIMIT_MESSAGE, {
      status: 429,
      headers: { "content-type": "text/plain; charset=utf-8", "retry-after": String(check.retryAfterSeconds) },
    });
  }
  if (!lookup) return null;
  const token = pathname.slice(RETO_LINK_PREFIX.length + 1).split("/")[0] ?? "";
  let live = false;
  try {
    live = TOKEN_SHAPE.test(token) && (await lookup(createHash("sha256").update(token).digest("hex"), now));
  } catch (error) {
    // The page checks again; a lookup error must not hide a good link.
    console.error("[retos] link lookup failed", error);
    return null;
  }
  return live ? null : new Response(NOT_FOUND_HTML, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
};
