"use client";

import { useActionState } from "react";
import { setAiEnabledAction, type AiAdminResult } from "@/app/actions/ai-admin";
import { buttonClass } from "@/lib/ui";

/** FIL-55 · the master AI on/off switch (a form, so it works before hydration too). */
export function AiSwitch({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<AiAdminResult | null, FormData>(setAiEnabledAction, null);
  const on = state?.ok ? state.enabled : enabled;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="enabled" value={on ? "off" : "on"} />
      <button type="submit" disabled={pending} className={buttonClass({ variant: on ? "ghost" : "primary", size: "sm", pending })} aria-pressed={on}>
        {pending ? "Guardando…" : on ? "Apagar la IA" : "Encender la IA"}
      </button>
      {state && !state.ok ? <span className="text-sm text-danger">{state.error}</span> : null}
    </form>
  );
}
