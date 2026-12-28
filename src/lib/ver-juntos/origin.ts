import { headers } from "next/headers";

/** The origin a room's link is shared with, so «Copiar» puts a full address on the clipboard. */
export const requestOrigin = async (): Promise<string> => {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
};
