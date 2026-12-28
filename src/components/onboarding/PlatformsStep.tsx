"use client";

import type { RefObject } from "react";
import { updateStreamingPlatforms } from "@/app/actions/profile";
import { PlatformToggleGrid } from "@/components/PlatformToggleGrid";
import { StepHeader } from "@/components/onboarding/StepHeader";
import type { Platform } from "@/db/enums";
import { formatUserPlatformsList } from "@/lib/streaming-platforms";

type PlatformsStepProps = {
  value: Platform[];
  onChange: (next: Platform[]) => void;
  isPending: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export const PlatformsStep = ({ value, onChange, isPending, headingRef }: PlatformsStepProps) => {
  const toggle = (platform: Platform) => {
    onChange(value.includes(platform) ? value.filter((item) => item !== platform) : [...value, platform]);
  };

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow="Dónde ves"
        title="Tus plataformas"
        lede="Inicio solo propone lo incluido en tus suscripciones de México. Renta y compra no cuentan."
      />
      <PlatformToggleGrid value={value} onToggle={toggle} disabled={isPending} variant="roomy" />
      <p className="min-h-5 text-sm text-fog" aria-live="polite">
        {value.length === 0
          ? "Elige al menos una para que Inicio tenga de dónde escoger."
          : `Inicio buscará en ${formatUserPlatformsList(value)}.`}
      </p>
    </div>
  );
};

export { updateStreamingPlatforms };
