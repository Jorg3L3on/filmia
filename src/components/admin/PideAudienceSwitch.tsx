"use client";

import { useActionState } from "react";
import { setPideAudienceAction, type PideAudienceResult } from "@/app/actions/pide";
import type { PideAudience } from "@/lib/pide/store";
import { buttonClass } from "@/lib/ui";

/** FIL-I66-2 · who sees the Para ti that asks Claude: only admins (to try it) or everyone. */
export function PideAudienceSwitch({ audience }: { audience: PideAudience }) {
  const [state, action, pending] = useActionState<PideAudienceResult | null, FormData>(setPideAudienceAction, null);
  const current = state?.ok ? state.audience : audience;
  const everyone = current === "everyone";
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">Para ti · le pregunta a Claude</span>
        <form action={action}>
          <input type="hidden" name="audience" value={everyone ? "admins" : "everyone"} />
          <button type="submit" disabled={pending} className={buttonClass({ variant: everyone ? "ghost" : "primary", size: "sm", pending })} aria-pressed={everyone}>
            {pending ? "Guardando…" : everyone ? "Solo para admins" : "Abrir a todos"}
          </button>
        </form>
      </div>
      <p className="text-sm text-fog">
        {everyone ? "Todos ven el Para ti nuevo." : "Solo los admins ven el Para ti nuevo; los demás siguen con el de preguntas."}
      </p>
      {state && !state.ok ? <span className="text-sm text-danger">{state.error}</span> : null}
    </div>
  );
}
