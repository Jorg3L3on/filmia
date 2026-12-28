import { cn } from "@/lib/cn";
import { glassIconClass } from "@/lib/ui";

/** The 44 px glass ✕ of the ficha's sheets. */
export const CloseDisc = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label="Cerrar" className={cn(glassIconClass, "size-11")}>
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" d="M7 7l10 10M17 7 7 17" />
    </svg>
  </button>
);
