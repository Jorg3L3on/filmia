import type { ReactNode } from "react";
import { BackDisc } from "@/components/PageHeader";
import { cn } from "@/lib/cn";

/** Glass card of the admin screens. */
export const adminCard = "vidrio-panel adm-panel";

/** Every /admin screen (FIL-143): the glass of the app, a way back and its title. */
export const AdminFrame = ({
  back,
  title,
  sub,
  wide = false,
  children,
  ...rest
}: {
  back: { href: string; label: string };
  title: string;
  sub?: ReactNode;
  wide?: boolean;
  children: ReactNode;
} & Record<`data-${string}`, string | boolean>) => (
  <div className={cn("adm", wide && "is-ancha")} {...rest}>
    <header className="adm-cabeza">
      <BackDisc href={back.href} label={back.label} />
      <div>
        <h1 className="text-balance font-serif text-[2rem] font-semibold leading-tight text-paper">{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
    </header>
    {children}
  </div>
);
