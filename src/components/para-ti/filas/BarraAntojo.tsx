import Link from "next/link";
import { ClockIcon } from "@/components/para-ti/icons";
import { Chispa } from "@/components/para-ti/filas/piezas";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

/** «Se me antoja…» and «Tus pedidos»: they stay on top while the rows go by. */
export const BarraAntojo = () => (
  <div className="fl-barra">
    <Link href="/para-ti/antojo" className={cn("cine-vidrio fl-antojo press-scale", focusRing)} data-para-ti="se-me-antoja">
      <Chispa />
      <span>Se me antoja…</span>
    </Link>
    <Link href="/para-ti/antojo/pedidos" className={cn("cine-disco fl-reloj press-scale", focusRing)} aria-label="Tus pedidos" data-para-ti="tus-pedidos">
      <ClockIcon />
    </Link>
  </div>
);
