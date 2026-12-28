"use client";

import { useEffect, useRef, type MouseEvent } from "react";

const STRAY_CLICK_MS = 350;

/**
 * A menu opened by a long press appears under the finger, and lifting it can click the option that
 * landed there (Chromium). That click follows a lift whose press began before the menu: drop it.
 */
export const useStrayClickGuard = () => {
  const pressedHere = useRef(false);
  const strayLiftAt = useRef(-Infinity);

  useEffect(() => {
    const onDown = () => {
      pressedHere.current = true;
    };
    const onUp = (event: PointerEvent) => {
      if (!pressedHere.current) strayLiftAt.current = event.timeStamp;
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
    };
  }, []);

  return (event: MouseEvent<HTMLElement>) => {
    if (!pressedHere.current && event.timeStamp - strayLiftAt.current < STRAY_CLICK_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
};
