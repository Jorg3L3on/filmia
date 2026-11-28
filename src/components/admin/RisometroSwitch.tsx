"use client";

import { useActionState } from "react";
import { setRisometroAiAction, type RisometroAdminResult } from "@/app/actions/risometro-admin";
import { buttonClass } from "@/lib/ui";

/** FIL-I62-2 · the AI reader's on/off switch (a form, so it works before hydration too). */
export function RisometroSwitch({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<RisometroAdminResult | null, FormData>(setRisometroAiAction, null);
  const on = state?.ok ? state.enabled : enabled;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="enabled" value={on ? "off" : "on"} />
      <button type="submit" disabled={pending} className={buttonClass({ variant: on ? "ghost" : "primary", size: "sm", pending })} aria-pressed={on}>
        {pending ? "Guardando…" : on ? "Apagar lector IA" : "Encender lector IA"}
      </button>
      {state && !state.ok ? <span className="text-sm text-danger">{state.error}</span> : null}
    </form>
  );
}
