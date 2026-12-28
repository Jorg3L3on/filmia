"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { takeRoomChanged } from "@/components/ver-juntos/room-changed";

/** FIL-I68-5 · asks the server for fresh data when the person comes back to the tab and every `everyMs` while it is open. */
const PROBE_URL = "/manifest.webmanifest";

/** Any answer means the server can be reached. */
const reachable = async () => {
  try {
    await fetch(PROBE_URL, { method: "HEAD", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
};

export function AutoRefresh({ everyMs = 15_000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let gone = false;
    // A refresh nobody asked for must fail in silence: a failed one would leave the app's
    // «Conexión perdida» on top of Sí and No. So it only starts when the server answers.
    const refresh = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if ((await reachable()) && !gone) router.refresh();
    };
    // Opened from the browser's copy of the page, with votes saved since (FIL-141).
    if (takeRoomChanged()) void refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    const timer = window.setInterval(refresh, everyMs);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
    };
  }, [router, everyMs]);
  return null;
}
