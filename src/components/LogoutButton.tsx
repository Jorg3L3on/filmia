"use client";

import { useTransition } from "react";
import { logoutUser } from "@/app/actions/auth";
import { SignOutIcon } from "@/components/profile/ProfileRows";
import { answerOr } from "@/lib/action-answer";
import { cn } from "@/lib/cn";
import { showActionError, TOAST_COPY } from "@/lib/toast-alerts";
import { focusRing } from "@/lib/ui";

/**
 * Salir as the last row of «Cuenta» (FIL-I25-2): 56 px, with the exit icon, no
 * confirmation (signing back in undoes it; decision FIL-I5).
 */
export const LogoutButton = () => {
  const [isPending, startTransition] = useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await answerOr(logoutUser, (error) => showActionError({ title: TOAST_COPY.couldNotLeave, description: error }));
    });
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isPending}
      aria-busy={isPending || undefined}
      className={cn(
        "group profile-row-press flex min-h-14 w-full items-center gap-3 py-2 pr-3.5 pl-4 text-left text-[15px] text-paper",
        "hover:bg-white/[0.04] active:bg-white/[0.08] disabled:opacity-70",
        focusRing,
        "focus-visible:-outline-offset-2",
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.12] text-white" aria-hidden="true">
        {isPending ? (
          <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        ) : (
          <SignOutIcon className="size-4 transition-transform duration-[var(--duration-hover)] ease-[var(--ease-out)] group-hover:translate-x-0.5" />
        )}
      </span>
      {isPending ? "Saliendo…" : "Salir"}
    </button>
  );
};
