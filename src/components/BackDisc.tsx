"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { markBackNavigation } from "@/components/NavOriginTracker";
import { discGoesBack } from "@/lib/back-disc";
import { cn } from "@/lib/cn";
import { readNavStack } from "@/lib/nav-origin";
import { hasSavesInFlight } from "@/lib/saves-in-flight";
import { glassIconClass } from "@/lib/ui";

const cameFrom = (href: string) => {
  try {
    return discGoesBack({
      stack: readNavStack(window.sessionStorage),
      current: `${window.location.pathname}${window.location.search}`,
      href,
      historyLength: window.history.length,
    });
  } catch {
    return false;
  }
};

/**
 * The one «atrás» of every sub-page (FIL-I44-17): a 44 px glass disc.
 * PageHeader, Cine's sub-pages and ¿La viste? share it.
 */
export const BackDisc = ({ href, label, className }: { href: string; label: string; className?: string }) => {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    // While something is being saved the link stays a link: going back could cut the save (FIL-134).
    if (hasSavesInFlight() || !cameFrom(href)) {
      return;
    }
    event.preventDefault();
    markBackNavigation();
    window.history.back();
  };
  return (
    <Link href={href} aria-label={label} onClick={onClick} className={cn(glassIconClass, "group size-11 shrink-0", className)}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-5 transition-transform duration-[var(--duration-hover)] group-hover:-translate-x-0.5"
      >
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </Link>
  );
};
