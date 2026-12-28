import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/cn";
import { isRemoteImage } from "@/lib/tmdb";
import { buttonClass } from "@/lib/ui";

/**
 * Chrome of the public share pages (FIL-I15-4): no app header or dock, the
 * backdrop's light behind, Filmia's mark on top and an invitation at the end.
 */
export const SharePage = ({
  backdropSrc,
  children,
  embedded = false,
  hideFooter = false,
  appHref = null,
}: {
  backdropSrc?: string | null;
  children: ReactNode;
  /** Inside the app shell, which already has the page's `<main>` (FIL-I41, UX-14). */
  embedded?: boolean;
  /** Signed in: no «Empieza tu diario» invitation. */
  hideFooter?: boolean;
  /** Signed in: the same thing inside the app, in place of the invitation. */
  appHref?: string | null;
}) => {
  const Root = embedded ? "div" : "main";
  return (
    // The app shell pads the page and paints its own light: a solid box here showed its edges.
    <Root className={cn("relative isolate min-h-dvh overflow-hidden text-paper", !embedded && "bg-canvas")}>
      {backdropSrc ? (
        <div className="absolute inset-x-0 top-0 -z-10 h-[70dvh] overflow-hidden [mask-image:linear-gradient(180deg,transparent,#000_14%,#000_45%,transparent)]" aria-hidden="true">
          <Image
            src={backdropSrc}
            alt=""
            fill
            sizes="100vw"
            priority
            className="scale-105 object-cover object-[center_25%] opacity-35 blur-[2px]"
            unoptimized={isRemoteImage(backdropSrc)}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-canvas/30 via-canvas/60 to-canvas" />
        </div>
      ) : null}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Link href="/" aria-label="Filmia" className="inline-flex min-h-11 items-center opacity-90 transition-opacity hover:opacity-100">
          <Logo size="sm" />
        </Link>
        {children}
        {appHref ? (
          <Link href={appHref} className={buttonClass({ size: "lg", className: "press-scale mt-2" })}>
            {appHref === "/" ? "Ir a Filmia" : "Abrir en Filmia"}
          </Link>
        ) : hideFooter ? null : (
          <footer className="mt-4 flex flex-col items-center gap-3 border-t border-white/10 pt-6 text-center">
            <p className="text-sm text-fog">Compartido desde Filmia, un diario de películas y series.</p>
            <Link
              href="/registro"
              className={buttonClass({ size: "lg", className: "press-scale" })}
            >
              Empieza tu diario
            </Link>
          </footer>
        )}
      </div>
    </Root>
  );
};
