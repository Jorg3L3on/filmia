"use client";

import type { RefObject } from "react";
import { answerNever, type GustoActionResult } from "@/app/actions/gusto";
import { StepHeader } from "@/components/onboarding/StepHeader";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { COMMON_ENTRIES, entryKey, entryLabel } from "@/lib/gusto/never-list";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

type NeverStepProps = {
  value: ReadonlySet<string>;
  onChange: (update: (current: ReadonlySet<string>) => ReadonlySet<string>) => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

/**
 * Bienvenida «¿Qué no ves nunca?» (FIL-I64-2), optional: the same common entries as «Tu gusto»,
 * as chips. Each tap writes at once (a confirmed «Nunca me muestres» entry, or its removal), so
 * leaving the step or skipping it needs no extra save.
 */
export const NeverStep = ({ value, onChange, headingRef }: NeverStepProps) => {
  const mark = (key: string, on: boolean) =>
    onChange((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  // Plain async, no transition: the next step never waits for a chip. A failure gives back this
  // chip alone, not the others tapped meanwhile.
  const toggle = async (type: string, entryValue: string, key: string) => {
    const on = !value.has(key);
    mark(key, on);
    const result = await answerOr<GustoActionResult>(
      () => answerNever(type, entryValue, on ? "confirm" : "remove"),
      (error) => ({ ok: false, error }),
    );
    if (!result.ok) {
      mark(key, !on);
      showActionError({ title: TOAST_COPY.couldNotSave, description: result.error });
    }
  };

  return (
    <div className="space-y-6">
      <StepHeader
        headingRef={headingRef}
        eyebrow="Opcional"
        title="¿Qué no ves nunca?"
        lede="Lo que marques no aparecerá en Inicio ni en Para ti. Puedes cambiarlo cuando quieras en Perfil › Tu gusto."
      />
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
              onClick={() => void toggle(entry.type, entry.value, key)}
            >
              {entryLabel(entry)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
