"use client";

import type { RefObject } from "react";
import { Logo } from "@/components/Logo";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { staggerStyle } from "@/lib/motion-style";

type IntroStepProps = {
  userName: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

/** In the order the steps really come (ONBOARDING_STEPS), the required one included (UX-01). */
const BEATS = [
  { icon: "m12 4 2.4 5 5.6.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.6-.8L12 4Z", title: "Tu favorita de siempre", text: "Para saber qué te mueve." },
  { icon: "M7 4.5h10v15H7zM4 7.5v9M20 7.5v9", title: "Lo mejor del año", text: "Marca lo que ya viste." },
  { icon: "M4 5.5h16v10.5H4zM9 19.5h6", title: "Tus plataformas", text: "Inicio solo propone lo que puedes ver ya." },
  { icon: "M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM6.8 6.8l10.4 10.4", title: "Lo que nunca ves", text: "Opcional: para no mostrártelo." },
  { icon: "M7 4.5h10v15l-5-3.6-5 3.6z", title: "Lo que quieres ver", text: "Elige 3 para que Inicio tenga de dónde partir." },
  { icon: "M19.5 14.5A8 8 0 0 1 9.5 4.5a7.6 7.6 0 1 0 10 10Z", title: "Tu hora de dormir", text: "Para que la peli acabe a tiempo." },
] as const;

export const IntroStep = ({ userName, headingRef }: IntroStepProps) => {
  const first = userName?.trim().split(/\s+/)[0] ?? null;
  return (
    <div className="flex min-h-full flex-col justify-center gap-8 py-6">
      <div className="fade-up flex justify-center">
        <Logo size="lg" />
      </div>
      <StepHeader
        headingRef={headingRef}
        align="center"
        size="lg"
        eyebrow="Cine. Historias. Emociones."
        title={
          first ? (
            <>
              Hola, {first}.
              <br />
              Vamos a preparar tu sala.
            </>
          ) : (
            <>
              Bienvenido a Filmia.
              <br />
              Vamos a preparar tu sala.
            </>
          )
        }
        lede={
          <span className="mx-auto block max-w-sm text-center">
            Unas preguntas rápidas, menos de dos minutos. Al final, Inicio ya sabrá qué proponerte esta noche.
          </span>
        }
      />
      <ol className="mx-auto grid w-full max-w-sm gap-2.5">
        {BEATS.map((beat, index) => (
          <li
            key={beat.title}
            className="stagger-in flex items-center gap-3 vidrio-panel px-3.5 py-3"
            style={staggerStyle(index + 3, 70)}
          >
            <span
              aria-hidden="true"
              className="vidrio flex size-10 shrink-0 items-center justify-center"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d={beat.icon} />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-paper">{beat.title}</span>
              <span className="block text-sm text-fog">{beat.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
};
