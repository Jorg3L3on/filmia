"use client";

import { ActiveNavLink } from "@/components/ActiveNavLink";
import { useNavTabMatch } from "@/components/useNavTabMatch";
import { cn } from "@/lib/cn";
import { desktopNavItems } from "@/lib/nav";
import { focusRing } from "@/lib/ui";

/** Desktop header nav: Hoy · Para ti · Buscar · Listas · Cine. Perfil is the avatar after it (FIL-I60-1); Salir lives at the end of Perfil. */
export const SiteHeaderNav = () => {
  // A ficha lights the tab it was opened from (FIL-I44-8).
  const matchTab = useNavTabMatch();
  return (
    <nav aria-label="Principal" className="hidden items-center gap-1 text-sm sm:flex">
      {desktopNavItems.map((item) => (
        <ActiveNavLink
          key={item.href}
          href={item.href}
          match={matchTab}
          className={(isCurrent) =>
            cn(
              "inline-flex min-h-9 items-center rounded-full px-3.5 tab-transition vidrio-toque relative",
              focusRing,
              isCurrent
                ? "vidrio font-medium"
                : "text-fog hover:bg-white/10 hover:text-paper",
            )
          }
        >
          {item.label}
        </ActiveNavLink>
      ))}
    </nav>
  );
};
