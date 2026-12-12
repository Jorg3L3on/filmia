"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** Shared pieces of Mayor o menor en grupo (FIL-I70): avatars, icons and buttons. */

const AVATAR_TONES = [
  "bg-[#ff7a45] text-[#2a1206]",
  "bg-[#8fb4ff] text-[#0b1630]",
  "bg-[#3dd68c] text-[#05200f]",
  "bg-[#f2c14e] text-[#2a1f03]",
  "bg-[#ff4f9e] text-[#2c0716]",
  "bg-[#b79cff] text-[#1a0d36]",
  "bg-[#5fd4d4] text-[#062222]",
  "bg-[#ff9466] text-[#2a1206]",
] as const;

/** By place in the list: eight people, eight colors, the same in setup, game and podium. */
export const avatarTone = (index: number) => AVATAR_TONES[((index % AVATAR_TONES.length) + AVATAR_TONES.length) % AVATAR_TONES.length]!;

/** The same eight colors as channels («r g b»), for rings and glows drawn with rgb(var(--x)). */
const AVATAR_RGB = ["255 122 69", "143 180 255", "61 214 140", "242 193 78", "255 79 158", "183 156 255", "95 212 212", "255 148 102"] as const;

export const avatarRgb = (index: number) => AVATAR_RGB[((index % AVATAR_RGB.length) + AVATAR_RGB.length) % AVATAR_RGB.length]!;

export const initialOf = (name: string) => (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase("es-MX");

export const Avatar = ({ index, name, className }: { index: number; name: string; className?: string }) => (
  <span
    className={cn("grid shrink-0 place-items-center rounded-full font-semibold leading-none", avatarTone(index), className)}
    aria-hidden="true"
  >
    {initialOf(name)}
  </span>
);

export const Icon = ({ name, className }: { name: "gear" | "back" | "up" | "down" | "close" | "plus" | "minus" | "shuffle" | "check" | "undo" | "skip" | "sound" | "mute" | "restart" | "flag" | "tv" | "bookmark"; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn("shrink-0", className ?? "size-5")}>
    {name === "gear" ? (
      <>
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ) : name === "back" ? (
      <path d="M15 5l-7 7 7 7" />
    ) : name === "up" ? (
      <path d="M6 15l6-6 6 6" />
    ) : name === "down" ? (
      <path d="M6 9l6 6 6-6" />
    ) : name === "close" ? (
      <path d="M6 6l12 12M18 6L6 18" />
    ) : name === "plus" ? (
      <path d="M12 5v14M5 12h14" />
    ) : name === "minus" ? (
      <path d="M5 12h14" />
    ) : name === "shuffle" ? (
      <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    ) : name === "check" ? (
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    ) : name === "undo" ? (
      <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    ) : name === "skip" ? (
      <path d="M5 4l10 8-10 8zM19 5v14" />
    ) : name === "sound" ? (
      <path d="M11 5 6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
    ) : name === "mute" ? (
      <path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" />
    ) : name === "restart" ? (
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
    ) : name === "flag" ? (
      <path d="M4 22V4a1 1 0 0 1 1-1h11l-2 5 2 5H5" />
    ) : name === "tv" ? (
      <>
        <rect x="2" y="4" width="20" height="13" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </>
    ) : (
      <path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    )}
  </svg>
);

/** The round buttons of the top bars (back, gear): 44 px at least. */
export const RoundButton = ({
  label,
  onClick,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className={cn(
      "grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-paper transition-colors hover:bg-white/15",
      focusRing,
      className,
    )}
  >
    {children}
  </button>
);

/** Two to three options of the same weight (Duración, Películas). */
export const Segmented = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-line bg-[#0b0e11] p-1">
    {options.map((option) => {
      const on = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={on}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors",
            on ? "bg-[#232b33] text-paper shadow-[inset_0_1px_0_rgba(255,255,255,.08)]" : "text-fog hover:text-paper",
            focusRing,
          )}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

/** An on/off switch with its label on the left. */
export const Switch = ({ on, onChange, children, hint }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; hint?: ReactNode }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    onClick={() => onChange(!on)}
    className={cn("flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-left", focusRing)}
  >
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-[15px] font-semibold text-paper">{children}</span>
      {hint ? <span className="text-xs text-fog">{hint}</span> : null}
    </span>
    <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-accent" : "bg-[#2a323b]")} aria-hidden="true">
      <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow transition-[left] duration-[var(--duration-tab)]", on ? "left-6" : "left-1")} />
    </span>
  </button>
);
