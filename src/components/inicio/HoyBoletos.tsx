import Link from "next/link";
import { HoyReintentar } from "@/components/inicio/HoyReintentar";
import { GameGlyph } from "@/components/juegos/portada/GameGlyph";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import type { Boleto } from "@/lib/inicio/hoy";
import { focusRing } from "@/lib/ui";

const POSTER_LEFT = ["left-2", "left-[1.5rem]", "left-[2.75rem]", "left-[4rem]", "left-[5.25rem]"];

/** Up to five posters overlapped like a hand of cards; the game's drawing when there are none. */
const Imagen = ({ boleto }: { boleto: Boleto }) => (
  <span className="relative grid h-[6.75rem] w-full place-items-center overflow-hidden bg-[#12161a]" aria-hidden="true">
    {boleto.posters.length === 0 ? (
      <GameGlyph id={boleto.glyph} />
    ) : boleto.id === "estreno" ? (
      <PosterImage name="" posterPath={boleto.posters[0]!} sizes="160px" tmdbSize="w185" ratio="fill" />
    ) : (
      <span className="relative block h-[5.25rem] w-[8.25rem]">
        {boleto.posters.map((posterPath, index) => (
          <span
            key={`${posterPath}-${index}`}
            className={cn("absolute top-0 h-[5.25rem] w-[3.5rem] overflow-hidden rounded-md border border-white/15 shadow-[0_8px_16px_-8px_#000]", POSTER_LEFT[index])}
            style={{ zIndex: index, rotate: `${(index - (boleto.posters.length - 1) / 2) * 4}deg` }}
          >
            <PosterImage name="" posterPath={posterPath} sizes="56px" tmdbSize="w185" ratio="fill" />
          </span>
        ))}
      </span>
    )}
  </span>
);

const Flecha = ({ activo }: { activo: boolean }) => (
  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", activo ? "bg-accent text-ink" : "border border-line text-fog")} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-4">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  </span>
);

/** One ticket: image, the perforation with its two notches, and the stub with name, state and arrow. */
const BoletoCard = ({ boleto }: { boleto: Boleto }) => (
  <Link
    href={boleto.href}
    data-boleto={boleto.id}
    className={cn("press-scale relative flex w-[9.75rem] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-surface", boleto.activo ? "border-accent/35" : "border-line", focusRing)}
  >
    <Imagen boleto={boleto} />
    <span className="relative block h-0 border-t border-dashed border-white/20" aria-hidden="true">
      <span className="absolute -left-2 -top-2 size-4 rounded-full bg-canvas" />
      <span className="absolute -right-2 -top-2 size-4 rounded-full bg-canvas" />
    </span>
    <span className="flex items-center gap-2 p-3">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold leading-tight text-paper">{boleto.name}</span>
        <span className={cn("block truncate text-xs", boleto.activo ? "text-accent" : "text-fog")}>{boleto.estado}</span>
      </span>
      <Flecha activo={boleto.activo} />
    </span>
  </Link>
);

/** «Hoy» (FIL-I85-2): the day's tickets in a row that fades out on the right when it goes on. */
export const HoyBoletos = ({ boletos }: { boletos: Boleto[] | null }) => (
  <section aria-labelledby="inicio-hoy" className="mt-6">
    <h2 id="inicio-hoy" className="mb-3 text-xl font-semibold tracking-tight">
      Hoy
    </h2>
    {boletos === null ? (
      <HoyReintentar />
    ) : (
      <div
        className={cn(
          "-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          boletos.length > 2 && "[mask-image:linear-gradient(to_right,#000_82%,transparent)]",
        )}
        data-inicio="boletos"
      >
        {boletos.map((boleto) => (
          <BoletoCard key={boleto.id} boleto={boleto} />
        ))}
      </div>
    )}
  </section>
);
