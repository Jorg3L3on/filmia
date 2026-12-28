"use client";

import { startTransition, useActionState, useState } from "react";
import { setAiLimitsAction, type AiLimitsResult } from "@/app/actions/ai-admin";
import { answerOr } from "@/lib/action-answer";
import { AI_JOBS, AI_JOB_LABEL, MAX_TOKENS_CEILING, PER_RUN_CEILING, type AiLimits } from "@/lib/ai/limits";
import { buttonClass, fieldClass } from "@/lib/ui";

const numberFormat = new Intl.NumberFormat("en-US");

/**
 * FIL-56 · Jorge's limits for each nightly Claude job: the most tokens one answer may use and how
 * many requests a night may send, plus the switch that turns them off. A form, so it saves before
 * hydration too; once hydrated it submits without React's automatic reset, which would put the
 * checkbox and the numbers back to their first values after each save.
 */
export function AiLimitsForm({ limits }: { limits: AiLimits }) {
  const [state, action, pending] = useActionState<AiLimitsResult | null, FormData>(
    (previous, formData) => answerOr(() => setAiLimitsAction(previous, formData), (error) => ({ ok: false, error })),
    null,
  );
  const saved = state?.ok ? state.limits : limits;
  const [limited, setLimited] = useState(saved.limited);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3"
    >
      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          name="limited"
          checked={limited}
          onChange={(event) => setLimited(event.target.checked)}
          className="mt-1 size-4 accent-[rgb(var(--accent-rgb))]"
        />
        <span className="flex flex-col gap-0.5">
          <span className="font-semibold">Aplicar límites</span>
          <span className="text-sm text-fog">
            {limited
              ? "Cada uso respeta los números de abajo."
              : `Sin límites: cada respuesta puede usar hasta ${numberFormat.format(MAX_TOKENS_CEILING)} tokens y cada noche se envía todo lo pendiente.`}
          </span>
        </span>
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_6.5rem] items-end gap-x-3 gap-y-2 text-sm">
        <span className="text-fog">Uso</span>
        <span className="text-fog">Tokens por respuesta</span>
        <span className="text-fog">Por noche</span>
        {AI_JOBS.map((job) => (
          <div key={job} className="contents">
            <span className="self-center">
              {AI_JOB_LABEL[job].name} <span className="text-fog">· {AI_JOB_LABEL[job].unit}</span>
            </span>
            <input
              type="number"
              name={`${job}.maxTokens`}
              defaultValue={saved.jobs[job].maxTokens}
              min={100}
              max={MAX_TOKENS_CEILING}
              step={100}
              disabled={!limited}
              aria-label={`${AI_JOB_LABEL[job].name}: tokens por respuesta`}
              className={fieldClass}
            />
            <input
              type="number"
              name={`${job}.perRun`}
              defaultValue={saved.jobs[job].perRun}
              min={0}
              max={PER_RUN_CEILING}
              disabled={!limited}
              aria-label={`${AI_JOB_LABEL[job].name}: ${AI_JOB_LABEL[job].unit} por noche`}
              className={fieldClass}
            />
          </div>
        ))}
      </div>
      <p className="text-sm text-fog">Claude cobra solo lo que escribe: subir los tokens evita respuestas cortadas, no las encarece.</p>
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <span className="font-semibold">Quién entra</span>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-center gap-x-3 gap-y-2 text-sm">
          <span>
            Títulos para tener retrato <span className="text-fog">· 0 = desde el primero</span>
          </span>
          <input
            type="number"
            name="audience.portraitMinTitles"
            defaultValue={saved.audience.portraitMinTitles}
            min={0}
            aria-label="Títulos para tener retrato"
            className={fieldClass}
          />
          <span>
            Días desde su última visita <span className="text-fog">· 0 = todos</span>
          </span>
          <input
            type="number"
            name="audience.activeDays"
            defaultValue={saved.audience.activeDays}
            min={0}
            max={3650}
            aria-label="Días desde su última visita"
            className={fieldClass}
          />
        </div>
        <p className="text-sm text-fog">Vale aunque los límites estén apagados. Los días cuentan para sugerencias y orden del mazo.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass({ variant: "ghost", size: "sm", pending })}>
          {pending ? "Guardando…" : "Guardar límites"}
        </button>
        {state?.ok ? <span className="text-sm text-success">Guardado.</span> : null}
        {state && !state.ok ? <span className="text-sm text-danger">{state.error}</span> : null}
      </div>
    </form>
  );
}
