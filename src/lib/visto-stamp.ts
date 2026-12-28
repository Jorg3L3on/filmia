/**
 * «VISTA · 9 nov» (FIL-I46-5): a rubber stamp drops by the toast once an entry lands in the
 * diary. Pure DOM like fly-to-nav; transform and opacity only; nothing with reduced motion.
 */

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «VISTA · 9 nov» for a local date. */
export const vistoStampLabel = (date: Date) => `VISTA · ${date.getDate()} ${MONTHS[date.getMonth()]}`;

const STAMP_GAP = 14;

/** Just above the toast; under it when the toast is at the top of the screen. */
export const stampTop = (toast: { top: number; bottom: number }, height: number) =>
  toast.top > height + STAMP_GAP * 2 ? toast.top - height - STAMP_GAP : toast.bottom + STAMP_GAP;

/** Longest the stamp may stay if `animationend` never fires (hidden tab). */
const STAMP_FALLBACK_MS = 2400;

export const dropVistoStamp = (date = new Date()) => {
  if (typeof document === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const stamp = document.createElement("div");
  stamp.setAttribute("aria-hidden", "true");
  stamp.className = "visto-stamp-drop";
  stamp.textContent = vistoStampLabel(date);
  document.body.appendChild(stamp);
  // It belongs to the toast that names the film: over the list it read as the next one's.
  requestAnimationFrame(() => {
    const toast = document.querySelector(".toast-host > :last-child")?.getBoundingClientRect();
    if (toast) stamp.style.top = `${stampTop(toast, stamp.offsetHeight)}px`;
  });
  const remove = () => stamp.remove();
  stamp.addEventListener("animationend", remove, { once: true });
  window.setTimeout(remove, STAMP_FALLBACK_MS);
};
