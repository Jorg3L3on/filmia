"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const REFRESH_MS = 4000;
const MAX_REFRESHES = 15;

/** Re-reads Hoy every few seconds while the pool is built (FIL-26); `onGiveUp` after a minute. */
const useWarmingRefresh = (onGiveUp?: () => void) => {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      if (count > MAX_REFRESHES) {
        window.clearInterval(timer);
        onGiveUp?.();
        return;
      }
      router.refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [router, onGiveUp]);
};

/** The deck already has Quiero ver: recommendations join it when they land, without a word. */
export const RecosRefresher = () => {
  useWarmingRefresh();
  return null;
};
