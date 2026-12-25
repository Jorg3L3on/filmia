"use client";

import { memo, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { WatchlistFicha } from "@/components/watchlist/WatchlistFicha";
import { drawsAtOnce, isOnScreen, SETTLED_STAGGER, startsWithList, watchRowNear } from "@/lib/watchlist-rows-drawn";

type WatchlistRowProps = ComponentProps<typeof WatchlistFicha> & { index: number };

/**
 * A row of the cartelera, drawn when it is about to be seen (FIL-119) and never taken away after.
 * Until then it is a short element with the title: `data-ficha` lets Back and the keyboard find it.
 */
const WatchlistRowImpl = ({ index, stagger, ...props }: WatchlistRowProps) => {
  const { ficha, expanded, selected } = props;
  // Drawn with the list, or while scrolling: then, the place it had, where it must not play the entry.
  const [drawn, setDrawn] = useState<"with-list" | number | null>(startsWithList(index) ? "with-list" : null);
  if (drawn === null && drawsAtOnce({ index, expanded, selected })) {
    setDrawn(startsWithList(index) ? "with-list" : index);
  }

  const waitingRef = useRef<HTMLLIElement>(null);
  // A new order, a filter or a fresh shuffle can put a waiting row on screen: no blank frame.
  useLayoutEffect(() => {
    if (waitingRef.current && isOnScreen(waitingRef.current.getBoundingClientRect(), window.innerHeight)) {
      setDrawn("with-list");
    }
  }, [index]);
  useLayoutEffect(() => {
    if (drawn === null && waitingRef.current) {
      return watchRowNear(waitingRef.current, () => setDrawn(index));
    }
  }, [drawn, index]);

  return drawn === null ? (
    <li ref={waitingRef} data-ficha={ficha.id} className="ficha-waiting">
      {ficha.name}
    </li>
  ) : (
    <WatchlistFicha {...props} stagger={drawn === index ? SETTLED_STAGGER : stagger} />
  );
};

export const WatchlistRow = memo(WatchlistRowImpl);
