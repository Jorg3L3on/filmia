import type { ReactNode } from "react";

/** Para ti's small line icons (FIL-128): one stroke weight, drawn on a 24 grid. */

const Icon = ({ size = 20, children, fill }: { size?: number; children: ReactNode; fill?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const ClockIcon = () => (
  <Icon>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
    <path d="M3.5 4.5v3.6h3.6M12 7.5V12l3 2" />
  </Icon>
);

export const PlayIcon = () => (
  <Icon size={16} fill>
    <path d="M8 5.6v12.8a.8.8 0 0 0 1.2.7l10.3-6.4a.8.8 0 0 0 0-1.4L9.2 4.9a.8.8 0 0 0-1.2.7Z" />
  </Icon>
);

export const ArrowIcon = () => (
  <Icon size={16}>
    <path d="M7 17 17 7M9 7h8v8" />
  </Icon>
);

export const BookmarkIcon = ({ filled }: { filled?: boolean }) => (
  <Icon fill={filled}>
    <path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1Z" />
  </Icon>
);

export const EyeIcon = () => (
  <Icon>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.6" />
  </Icon>
);

export const CloseIcon = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
  </Icon>
);

export const SendIcon = () => (
  <Icon size={18}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Icon>
);

/** Claude's spark: it marks what Claude wrote. */
export const SparkIcon = () => (
  <Icon size={14} fill>
    <path d="M12 3.5 13.7 9a2 2 0 0 0 1.3 1.3l5.5 1.7-5.5 1.7a2 2 0 0 0-1.3 1.3L12 20.5 10.3 15A2 2 0 0 0 9 13.7L3.5 12 9 10.3A2 2 0 0 0 10.3 9L12 3.5Z" />
  </Icon>
);
