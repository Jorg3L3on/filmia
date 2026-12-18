import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Empezar } from "@/lib/inicio/hoy";
import { focusRing } from "@/lib/ui";

/** «Para empezar» (FIL-I85-6): the three first steps of an account that has just arrived, the done ones ticked. */
export const ParaEmpezar = ({ empezar }: { empezar: Empezar | null }) => {
  if (!empezar) return null;
  return (
    <section aria-labelledby="inicio-empezar" data-inicio="empezar" className="inicio-empezar inicio-enter mt-5">
      <h2 id="inicio-empezar" className="px-3 pb-0.5 pt-2 text-[11px] font-semibold uppercase leading-4 tracking-[0.16em] text-accent">
        {empezar.eyebrow}
      </h2>
      <ol>
        {empezar.pasos.map((paso) => (
          <li key={paso.n}>
            <Link href={paso.href} className={cn("flex min-h-[60px] items-center gap-3 rounded-[18px] px-3 py-2", focusRing)}>
              {paso.done ? (
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success/[0.14] text-success" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              ) : (
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/[0.16] font-serif text-base font-bold text-accent tabular-nums" aria-hidden="true">
                  {paso.n}
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("text-[0.9375rem] font-semibold", paso.done ? "text-fog" : "text-paper")}>
                  {paso.done ? <span className="sr-only">Hecho: </span> : null}
                  {paso.title}
                </span>
                <span className="text-[0.78rem] text-fog text-pretty">{paso.line}</span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-[18px] shrink-0 text-fog" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
};
