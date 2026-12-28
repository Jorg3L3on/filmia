"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { catalogHref, type CatalogQuery } from "@/lib/catalog-href";
import { formatMonthHeading, monthCountSuffix, shiftMonthParam } from "@/lib/dates";
import { glassIconClass } from "@/lib/ui";

/** Past this the month is not coming: the header goes back to the one on screen and says so. */
const GIVE_UP_MS = 9000;

type DiaryMonthNavProps = {
  pathname: string;
  month: string;
  /** The current month in Mexico: there is no arrow past it. */
  lastMonth: string;
  query: CatalogQuery;
  countLabel?: string;
  /** The view switch, on the count's row. */
  children: ReactNode;
};

/**
 * The month between its two arrows. A tap answers at once (01-5): the name changes to the month
 * asked for, its arrow turns and the page under it dims (`data-mes-cargando`, diario.css) until it
 * lands. With no signal, or when it never lands, it says so and stays on the month on screen.
 */
export const DiaryMonthNav = ({ pathname, month, lastMonth, query, countLabel, children }: DiaryMonthNavProps) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<{ month: string; step: -1 | 1 } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [landed, setLanded] = useState(month);

  // The month arrived (these arrows, Back, a filter): what was being asked for is over.
  if (month !== landed) {
    setLanded(month);
    setFailed(null);
    if (target?.month === month) {
      setTarget(null);
    }
  }
  // The navigation ended and this is still the old month: it failed.
  const [wasPending, setWasPending] = useState(false);
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending && target && target.month !== month) {
      setFailed(target.month);
      setTarget(null);
    }
  }

  useEffect(() => {
    if (!target) {
      return;
    }
    const timer = window.setTimeout(() => {
      setFailed(target.month);
      setTarget(null);
    }, GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [target]);

  const shown = target?.month ?? month;
  const prev = shiftMonthParam(shown, -1);
  const next = shiftMonthParam(shown, 1);
  const hrefOf = (value: string) => catalogHref(pathname, { ...query, month: value });

  const go = (value: string, step: -1 | 1) => {
    setFailed(null);
    if (!navigator.onLine) {
      setTarget(null);
      setFailed(value);
      return;
    }
    setTarget({ month: value, step });
    startTransition(() => router.push(hrefOf(value)));
  };

  const arrow = (value: string, step: -1 | 1) => (
    <Link
      href={hrefOf(value)}
      aria-label={`${step < 0 ? "Mes anterior" : "Mes siguiente"}, ${formatMonthHeading(value)}`}
      className={cn(glassIconClass, "size-11")}
      onNavigate={(event) => {
        event.preventDefault();
        go(value, step);
      }}
    >
      {target?.step === step ? (
        <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <ChevronIcon step={step} />
      )}
    </Link>
  );

  return (
    <header className="space-y-2" data-mes-cargando={target ? "" : undefined}>
      <div className="flex items-center justify-between gap-2">
        {arrow(prev, -1)}
        <h2
          className="min-w-0 text-balance text-center font-serif text-2xl leading-tight tracking-tight text-paper first-letter:uppercase sm:text-[1.85rem]"
          aria-busy={target ? true : undefined}
        >
          {formatMonthHeading(shown)}
        </h2>
        {next > lastMonth ? <span className="size-11 shrink-0" aria-hidden="true" /> : arrow(next, 1)}
      </div>
      {/* With large text the count takes its own row instead of running under the switch (01-17). */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="grow basis-28 text-sm text-mist tabular-nums" role="status">
          {target ? "Cargando el mes…" : countLabel ? `${countLabel} ${monthCountSuffix(month)}` : null}
        </p>
        {children}
      </div>
      {failed ? (
        <p role="alert" className="vidrio-aviso" data-diario="mes-fallo">
          No se pudo abrir {formatMonthHeading(failed)}. Revisa tu señal y toca la flecha otra vez.
        </p>
      ) : null}
    </header>
  );
};

const ChevronIcon = ({ step }: { step: -1 | 1 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={step < 0 ? "M14.5 6 8.5 12l6 6" : "M9.5 6 15.5 12l-6 6"} />
  </svg>
);
