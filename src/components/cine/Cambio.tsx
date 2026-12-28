"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useOptimistic, useTransition, type MouseEvent, type ReactNode } from "react";
import { retargetCurrentNav } from "@/components/NavOriginTracker";
import { cn } from "@/lib/cn";

type Cambio = {
  /** What the user just asked for; the content of the page may still be the previous one. */
  shown: string;
  go: (next: string, href: string) => void;
};

const CambioContext = createContext<Cambio | null>(null);

/**
 * Another year or another order of the same page (FIL-151): what you tap is marked at once and the
 * content waits, dimmed, until the new one arrives. It replaces the page in the history, so
 * «Volver a Cine» still goes back to Cine.
 */
export const CambioProvider = ({ value, children, className }: { value: string; children: ReactNode; className?: string }) => {
  const router = useRouter();
  const [shown, setShown] = useOptimistic(value);
  const [pending, start] = useTransition();
  const go = (next: string, href: string) => {
    if (next === shown) {
      return;
    }
    start(() => {
      setShown(next);
      retargetCurrentNav(href.split("#")[0]!);
      router.replace(href, { scroll: false });
    });
  };
  return (
    <CambioContext.Provider value={{ shown, go }}>
      <div aria-busy={pending} data-cambio={pending ? "" : undefined} className={cn("cine-cambio", className)}>
        {children}
      </div>
    </CambioContext.Provider>
  );
};

export const useCambio = (value: string) => {
  const cambio = useContext(CambioContext);
  return {
    shown: cambio?.shown ?? value,
    /** For a link: a plain tap changes in place, a modified one keeps doing what the browser does. */
    onLink: (next: string, href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      if (!cambio || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();
      cambio.go(next, href);
    },
    go: (next: string, href: string) => cambio?.go(next, href),
  };
};
