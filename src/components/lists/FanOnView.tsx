"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Listas «Abanico» (FIL-I46-3): sets `data-fan` once the card is mostly in view, so its back
 * posters fan out — once per entry, never in a loop. The cover itself never changes.
 */
export const FanOnView = ({ children, className }: { children: ReactNode; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          node.dataset.fan = "";
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className} data-fan-card>
      {children}
    </div>
  );
};
