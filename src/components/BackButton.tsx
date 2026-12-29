"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { useNavOrigin } from "@/components/NavOriginTracker";
import { markBackNavigation } from "@/lib/back-visit";
import { cn } from "@/lib/cn";
import { HOME_ENTRY, pathOf, type NavEntry } from "@/lib/nav-origin";
import { glassIconClass } from "@/lib/ui";

type BackButtonProps = {
  className?: string;
  /** Disc only (the label stays as the accessible name). */
  compact?: boolean;
  /** Hide entirely when the page was not opened from another Filmia page (Buscar, F6). */
  hideWithoutOrigin?: boolean;
  /** Folded to the disc while scrolling down (ficha); the label slides back on the way up. */
  collapsed?: boolean;
  /** Also hidden when the origin is this page family (Buscar's person view opened from Buscar's own search). */
  hideWhenOriginPath?: string;
  /** Where to go when the page was not opened from another Filmia page (default Hoy). */
  fallback?: NavEntry;
};

/** Notifies once on subscribe, so React re-renders after hydration (see useMountedNow). */
const createHydratedStore = () => {
  let hydrated = false;
  return {
    subscribe(listener: () => void) {
      if (!hydrated) {
        hydrated = true;
        listener();
      }
      return () => {};
    },
    getSnapshot: () => hydrated,
    getServerSnapshot: () => false,
  };
};

/** False in the server render and during hydration: the origin lives in sessionStorage. */
const useHydrated = () => {
  const [store] = useState(createHydratedStore);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
};

/**
 * «‹ Hoy · Terror»: back to the exact page this one was opened from. Same
 * result as the browser / iOS edge-swipe back when the origin is the previous
 * history entry; a direct link or a cold PWA start pushes the origin, or Hoy.
 */
export const BackButton = ({
  className,
  compact = false,
  hideWithoutOrigin = false,
  collapsed = false,
  hideWhenOriginPath,
  fallback = HOME_ENTRY,
}: BackButtonProps) => {
  const router = useRouter();
  const hydrated = useHydrated();
  const { origin, label: originLabel, action } = useNavOrigin();
  const label = origin ? originLabel : fallback.label;

  if (hideWithoutOrigin && (!hydrated || !origin)) {
    return null;
  }
  if (hideWhenOriginPath && origin && pathOf(origin.href) === hideWhenOriginPath) {
    return null;
  }
  // Until the origin is known the button is a disc; it grows into «‹ origen» (never a wrong «Hoy»).
  const showLabel = hydrated && !compact;

  const href = origin?.href ?? fallback.href;
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    const next = action();
    markBackNavigation();
    if (next.kind === "back") {
      router.back();
    } else {
      router.push(origin ? next.href : fallback.href);
    }
  };

  return (
    <Link
      href={href}
      prefetch={false}
      onClick={handleClick}
      aria-label={hydrated ? `Volver a ${label}` : "Volver"}
      className={cn(
        glassIconClass,
        showLabel
          ? cn("back-pill back-pill-in h-11 max-w-[min(15rem,60vw)] text-sm font-semibold", collapsed && "is-collapsed")
          : "size-11",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-5 shrink-0"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {showLabel ? (
        <span className="back-pill-label truncate" aria-hidden={collapsed || undefined}>
          {label}
        </span>
      ) : null}
    </Link>
  );
};
