"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import { menuVia, type SearchMenuVia } from "@/components/tmdb-search/SearchRowMenu";
import { useLongPress } from "@/lib/motion";
import type { TmdbCatalogResult } from "@/lib/tmdb";

/** Holding (or right-clicking) a result's link opens its shortcuts, anchored to that link. */
export const useHoldMenu = (
  result: TmdbCatalogResult,
  onMenu?: (result: TmdbCatalogResult, anchor: DOMRect, via: SearchMenuVia) => void,
) => {
  const ref = useRef<HTMLAnchorElement>(null);
  const firedRef = useRef(false);
  const openMenu = (pointerType: string) => {
    const node = ref.current;
    if (!onMenu || !node) {
      return;
    }
    firedRef.current = true;
    navigator.vibrate?.(8);
    onMenu(result, node.getBoundingClientRect(), menuVia(pointerType));
  };
  const longPress = useLongPress(openMenu);

  return {
    ref,
    holdProps: {
      onClickCapture: (event: MouseEvent) => {
        // The long press already opened the menu: the release is not a tap.
        if (firedRef.current) {
          firedRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      },
      onContextMenu: (event: MouseEvent) => {
        if (!onMenu) {
          return;
        }
        event.preventDefault();
        openMenu("mouse");
        // A right click never ends in a click: nothing to swallow.
        firedRef.current = false;
      },
      ...(onMenu
        ? {
            ...longPress,
            onPointerDown: (event: PointerEvent) => {
              // A new gesture: whatever the last hold left behind is not this tap's.
              firedRef.current = false;
              longPress.onPointerDown(event);
            },
          }
        : {}),
    },
  };
};
