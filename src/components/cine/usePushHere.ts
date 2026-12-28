"use client";

import { useEffect, useState } from "react";
import { currentPushSubscription, hasServiceWorker } from "@/components/ServiceWorkerRegister";

/** Where the switch is: the «Tu Filmia» card of Perfil. */
export const PUSH_SETTINGS_HREF = "/perfil#tu-filmia";

const SEEK_MAX_MS = 6000;
const SEEK_HOLD_MS = 800;

/**
 * Call it when opening `PUSH_SETTINGS_HREF`: that card arrives after the page does, so the browser
 * finds nothing at the «#» and stays at the top. This waits for it; any touch of the user wins.
 */
export const seekPushSettings = () => {
  const [path, id] = PUSH_SETTINGS_HREF.split("#") as [string, string];
  const started = performance.now();
  let foundAt: number | null = null;
  let stopped = false;
  const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  const stop = () => {
    stopped = true;
    for (const event of events) {
      window.removeEventListener(event, stop);
    }
  };
  const step = () => {
    const now = performance.now();
    if (stopped) {
      return;
    }
    if (now - started > SEEK_MAX_MS || (foundAt !== null && now - foundAt > SEEK_HOLD_MS)) {
      stop();
      return;
    }
    const card = window.location.pathname === path ? document.getElementById(id) : null;
    if (card) {
      foundAt ??= now;
      card.scrollIntoView({ block: "start", behavior: "instant" });
    }
    window.requestAnimationFrame(step);
  };
  for (const event of events) {
    window.addEventListener(event, stop, { passive: true });
  }
  window.requestAnimationFrame(step);
};

/** Push on for this account on this device: permission granted and a live subscription. */
export const pushOnThisDevice = async () => {
  try {
    if (!hasServiceWorker() || typeof Notification === "undefined" || Notification.permission !== "granted") {
      return false;
    }
    return Boolean(await currentPushSubscription());
  } catch {
    return false;
  }
};

/** null until the device answers: nothing is promised before knowing. */
export const usePushHere = () => {
  const [push, setPush] = useState<boolean | null>(null);
  useEffect(() => {
    let gone = false;
    void pushOnThisDevice().then((on) => {
      if (!gone) {
        setPush(on);
      }
    });
    return () => {
      gone = true;
    };
  }, []);
  return push;
};
