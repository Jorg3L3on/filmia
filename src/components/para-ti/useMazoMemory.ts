"use client";

import { useCallback, useEffect, useRef } from "react";
import { recordParaTiMemory, type MemoryWrite } from "@/app/actions/para-ti";
import { MEMORY_BATCH_MAX, PASSED_MIN_MS } from "@/lib/para-ti/memory";
import type { ParaTiTitle } from "@/lib/para-ti/rank";

/** Cards on each side of the centred one that count as dealt (the shelf's visible window). */
const DEALT_SPAN = 3;
/** One write per scroll pause. */
const FLUSH_AFTER_MS = 1500;

/**
 * The mazo's memory (FIL-I64-6): which cards entered the window («dealt», once per visit), which
 * were centred for a second and left without an action («passed»), and the vein of what was saved
 * or set for tonight («opened»). Batched: one server write per pause, best effort.
 */
export const useMazoMemory = (antojo: string, titles: readonly ParaTiTitle[]) => {
  const queue = useRef<MemoryWrite[]>([]);
  const dealt = useRef(new Set<string>());
  const current = useRef<{ title: ParaTiTitle; since: number; acted: boolean } | null>(null);
  const timer = useRef(0);
  const list = useRef(titles);
  useEffect(() => {
    list.current = titles;
  }, [titles]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    while (queue.current.length > 0) {
      const batch = queue.current.splice(0, MEMORY_BATCH_MAX);
      void recordParaTiMemory(batch).catch(() => null);
    }
  }, []);

  const push = useCallback(
    (event: MemoryWrite) => {
      queue.current.push(event);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, FLUSH_AFTER_MS);
    },
    [flush],
  );

  const centred = useCallback(
    (title: ParaTiTitle) => {
      const previous = current.current;
      if (previous && previous.title.catalogId !== title.catalogId && !previous.acted && Date.now() - previous.since >= PASSED_MIN_MS) {
        push({ catalogId: previous.title.catalogId, kind: "passed", antojo, vein: previous.title.vein ?? null });
      }
      if (!previous || previous.title.catalogId !== title.catalogId) current.current = { title, since: Date.now(), acted: false };
      const index = list.current.findIndex((item) => item.catalogId === title.catalogId);
      for (const item of list.current.slice(Math.max(0, index - DEALT_SPAN), index + DEALT_SPAN + 1)) {
        if (dealt.current.has(item.catalogId)) continue;
        dealt.current.add(item.catalogId);
        push({ catalogId: item.catalogId, kind: "dealt", antojo, vein: item.vein ?? null });
      }
    },
    [antojo, push],
  );

  /** An action on the centred card: it was not passed. Saves and «Esta noche» count for its vein. */
  const acted = useCallback(
    (catalogId: string, positive = false) => {
      if (current.current?.title.catalogId === catalogId) current.current.acted = true;
      const title = list.current.find((item) => item.catalogId === catalogId);
      if (positive && title?.vein) push({ catalogId, kind: "opened", antojo, vein: title.vein });
    },
    [antojo, push],
  );

  useEffect(() => () => flush(), [flush]);

  return { centred, acted };
};
