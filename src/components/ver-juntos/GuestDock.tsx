"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const INVITATIONS = ["/unirse", "/unirse-sala", "/ver-juntos"];

/**
 * FIL-141 · without a session, no app bar on the pages someone reaches with an invitation: every tab
 * would take them out of the room to «Iniciar sesión». Anywhere else the bar stays.
 */
export function GuestDock({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return INVITATIONS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ? null : children;
}
