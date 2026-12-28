import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

type ProfileSwitchProps = { on: boolean; label: string; disabled?: boolean; onClick: () => void };

/** Perfil's one switch, in the house glass: clear when off, white when on. 44 px to the touch. */
export const ProfileSwitch = ({ on, label, disabled = false, onClick }: ProfileSwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={cn(
      "vidrio relative inline-flex h-7 w-12 shrink-0 items-center disabled:opacity-60",
      "after:absolute after:-inset-2 after:content-['']",
      on && "vidrio-elegido",
      focusRing,
    )}
  >
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-[1.375rem] rounded-full shadow transition-transform duration-[var(--duration-hover)] ease-[var(--ease-out)]",
        on ? "translate-x-[1.4375rem] bg-[#14181d]" : "translate-x-[0.1875rem] bg-paper",
      )}
    />
  </button>
);
