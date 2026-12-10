"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** FIL-I68-5 · asks the server for fresh data when the person comes back to the tab and every `everyMs` while it is open. */
export function AutoRefresh({ everyMs = 15_000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, everyMs);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [router, everyMs]);
  return null;
}
