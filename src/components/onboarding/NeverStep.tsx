"use client";

import type { RefObject } from "react";
import { useState, useTransition } from "react";
import { answerNever } from "@/app/actions/gusto";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { cn } from "@/lib/cn";
import { COMMON_ENTRIES, entryKey, entryLabel } from "@/lib/gusto/never-list";
import { focusRing } from "@/lib/ui";

type NeverStepProps = {
  value: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

/**
 * Bienvenida «¿Qué no ves nunca?» (FIL-I64-2), optional: the same common entries as «Tu gusto»,
 * as chips. Each tap writes at once (a confirmed «Nunca me muestres» entry, or its removal), so
 * leaving the step or skipping it needs no extra save.
 */
export const NeverStep = ({ value, onChange, headingRef }: NeverStepProps) => {
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const toggle = (type: string, entryValue: string, key: string) => {
    const on = !value.has(key);
    const next = new Set(value);
    if (on) next.add(key);
    else next.delete(key);
    onChange(next);
    setError(null);
    startTransition(async () => {
      try {
        const result = await answerNever(type, entryValue, on ? "confirm" : "remove");
        if (!result.ok) throw new Error(result.error);
      } catch {
        onChange(value);
        setError("No se guardó. Inténtalo otra vez.");
      }
    });
  };

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow="Opcional"
        title={
          <>
            ¿Qué no ves <span className="text-accent">nunca</span>?
          </>
        }
        lede="Lo que marques no aparecerá en Hoy ni en Para ti. Puedes cambiarlo cuando quieras en Perfil › Tu gusto."
      />
      {error ? (
        <p role="alert" className="rounded-xl border border-danger-line bg-danger-well px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Lo que nunca ves">
        {COMMON_ENTRIES.map((entry) => {
          const key = entryKey(entry);
          return (
            <button
              key={key}
              type="button"
              role="checkbox"
              aria-checked={value.has(key)}
              className={cn("para-ti-option", focusRing)}
              onClick={() => toggle(entry.type, entry.value, key)}
            >
              {entryLabel(entry)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
