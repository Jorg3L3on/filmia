import { updateTag } from "next/cache";

/** Carried by no cached data on purpose: expiring it only reaches the browser of whoever saved. */
const SAVE_TAG = "filmia-save";

/**
 * After a person's write in a Server Action (FIL-123): the answer brings the current page again and
 * the browser drops every other page it visited or prefetched (`staleTimes.dynamic`, 30 s), the same
 * as `revalidatePath`. But `revalidatePath("/perfil")` also expires the shared TMDB / OMDb entries
 * that /perfil reads, for everyone; this leaves them alone. `refresh()` is not enough: it keeps the
 * prefetched pages. Throws outside a Server Action, like `updateTag`.
 */
export const refreshAfterSave = () => updateTag(SAVE_TAG);

/** For writes the MCP tools and scripts also make: there, there is no browser to refresh. */
export const refreshAfterSharedWrite = () => {
  try {
    refreshAfterSave();
  } catch {
    // Outside a Server Action. Pages read the database on every request: nothing to expire.
  }
};
