import type { CSSProperties, ReactNode } from "react";

/** Para ti's light: one warm wash behind the page (the per-mood rooms left with the mood grid, FIL-I65-6). */
const ROOM = { rgb: "255 122 69", rgb2: "201 178 255" } as const;

const roomStyle = { "--room-rgb": ROOM.rgb, "--room-rgb-2": ROOM.rgb2 } as CSSProperties;

/**
 * Para ti's room (FIL-I60-4): a light painted behind the page. Gradients and opacity only; it
 * never loops, so reduced motion has nothing to stop.
 */
export const ParaTiRoom = ({ children }: { children: ReactNode }) => (
  <div className="para-ti" data-antojo="inicio" data-entrance="still" style={roomStyle}>
    <div className="para-ti-backdrop" aria-hidden="true">
      <div className="para-ti-light" data-room="inicio" data-active style={roomStyle} />
    </div>
    {children}
  </div>
);
