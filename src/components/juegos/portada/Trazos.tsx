import { cn } from "@/lib/cn";

const TRAZOS = {
  atras: "M15 5l-7 7 7 7",
  sig: "m9 6 6 6-6 6",
  mas: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  menos: "M12 5v14M5.5 12.5 12 19l6.5-6.5",
  ok: "m5 12.5 4.5 4.5L19 7.5",
  x: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  plus: "M12 5v14M5 12h14",
  barras: "M5 19v-6h4v6M10 19V8h4v11M15 19v-8h4v8",
} as const;

/** The line icons of the portada of Extras. */
export const Trazo = ({ name, size = 20, className }: { name: keyof typeof TRAZOS; size?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={cn("ex-ic", className)}>
    <path d={TRAZOS[name]} />
  </svg>
);

/** Today's dailies as tickets: gold for the ones played. */
export const Boletos = ({ played, total, grandes = false }: { played: number; total: number; grandes?: boolean }) => (
  <span role="img" aria-label={`${played} de ${total} diarias jugadas hoy`} className={cn("ex-boletos", grandes && "is-grandes")} data-extras="boletos">
    {Array.from({ length: total }, (_, index) => (
      <i key={index} className="ex-boleto" data-on={index < played ? "" : undefined} />
    ))}
  </span>
);
