import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

type AuthScreenProps = {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export const AuthScreen = ({
  title,
  eyebrow = "Cine, historias y emociones",
  children,
  footer,
}: AuthScreenProps) => (
  <div className="flex min-h-[100dvh] flex-col bg-[radial-gradient(ellipse_90%_55%_at_50%_0%,_rgb(217_234_208/0.13)_0%,_transparent_70%)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
    <div className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
      <div className="w-full space-y-6 vidrio-panel p-6 sm:p-7">
        <div className="space-y-3 text-center">
          <Logo size="lg" className="justify-center" />
          <h1 className="font-serif text-3xl tracking-tight text-paper">{title}</h1>
          {eyebrow ? <p className="text-sm text-fog">{eyebrow}</p> : null}
        </div>
        {children}
        {footer}
      </div>
    </div>
  </div>
);

/** The way to the other form: white, with a chevron and room for the finger. */
export const AuthLink = ({ href, lead, children }: { href: string; lead: string; children: ReactNode }) => (
  <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-fog">
    {lead}
    <Link href={href} className={cn("inline-flex min-h-11 items-center gap-1 px-1 font-semibold text-paper", focusRing)}>
      {children}
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </Link>
  </p>
);
