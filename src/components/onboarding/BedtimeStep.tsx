"use client";

import type { RefObject } from "react";
import { BedtimeDial, nightEndsStatusCopy, useNightEndsSave } from "@/components/onboarding/BedtimeDial";
import { StepHeader } from "@/components/onboarding/StepHeader";
import type { NightEnds } from "@/lib/tonight/types";

type BedtimeStepProps = {
  value: NightEnds;
  onChange: (next: NightEnds) => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export const BedtimeStep = ({ value, onChange, headingRef }: BedtimeStepProps) => {
  const { status, persist } = useNightEndsSave(value, onChange);

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow="Tu reloj"
        title="¿Hasta qué hora ves?"
        lede="Con esto Inicio te dice si termina a tiempo: «acaba a las 23:19» o «se pasa 14 min»."
      />

      <BedtimeDial
        value={value}
        onChange={(next) => {
          onChange(next);
          persist(next);
        }}
      />

      {status === "error" ? (
        <p role="alert" className="vidrio-aviso text-center">
          {nightEndsStatusCopy(status)}
        </p>
      ) : (
        <p className="min-h-5 text-center text-sm text-fog" aria-live="polite">
          {nightEndsStatusCopy(status)}
        </p>
      )}
    </div>
  );
};
