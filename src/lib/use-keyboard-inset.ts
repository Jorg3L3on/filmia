"use client";

import { useEffect } from "react";
import { clearKeyboard, writeKeyboard } from "@/lib/keyboard-inset";

/**
 * Mirror the phone's keyboard into `--keyboard-inset` on <html> while `enabled`.
 * Lets a sticky action bar ride above the keyboard.
 */
export const useKeyboardInset = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const sync = () => {
      if (viewport) {
        writeKeyboard(root, window);
      }
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      clearKeyboard(root);
    };
  }, [enabled]);
};
