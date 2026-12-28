import { unstable_rethrow } from "next/navigation";
import { NEXT_UNEXPECTED_RESPONSE } from "@/lib/session-expired-copy";
import { isNetworkFailure } from "@/lib/toast-alerts";

/** What a save says when it never reached the server. The browser's own words are in English. */
export const SAVE_OFFLINE = "Sin conexión. Revisa tu señal e inténtalo otra vez.";

/** The line to show for a save that threw: ours when it brings one, never the browser's or Next's. */
export const actionErrorMessage = (error: unknown, fallback = "No se pudo guardar.") => {
  if (isNetworkFailure(error)) {
    return SAVE_OFFLINE;
  }
  return error instanceof Error && error.message && error.message !== NEXT_UNEXPECTED_RESPONSE
    ? error.message
    : fallback;
};

/**
 * Waits for a Server Action and turns a call that never arrived into its own «it failed» answer.
 * Without this, the rejection leaves the transition or the form, reaches the error boundary and
 * replaces the page, with whatever was typed in it. A redirect of Next goes through.
 */
export const answerOr = async <T,>(
  ask: () => Promise<T>,
  failed: (message: string, caught: unknown) => T,
): Promise<T> => {
  try {
    return await ask();
  } catch (caught) {
    unstable_rethrow(caught);
    return failed(actionErrorMessage(caught), caught);
  }
};
