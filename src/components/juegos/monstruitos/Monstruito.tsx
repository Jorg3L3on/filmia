import type { CSSProperties } from "react";
import CRITTERS from "@/components/juegos/monstruitos/critters.json";
import { cn } from "@/lib/cn";

/**
 * The games' avatars (FIL-I96): 30 monstruitos with no gender, age or skin color, each with three
 * faces. Drawn with DiceBear's «Critters» style (CC0 1.0) and kept here as plain SVG, so nothing
 * is fetched or generated at run time. The body takes the color of the person's seat.
 */

export const CRITTER_COUNT = CRITTERS.length;

export type Gesto = "n" | "ok" | "no";

/** Seat colors: the person's color, the ink on it and its deep tone. */
export const BUTACAS = [
  { color: "#ff7a45", tinta: "#2a1206", hondo: "#8a3213" },
  { color: "#8fb4ff", tinta: "#0b1630", hondo: "#2c4594" },
  { color: "#3dd68c", tinta: "#05200f", hondo: "#11714a" },
  { color: "#f2c14e", tinta: "#2a1f03", hondo: "#85600c" },
  { color: "#ff8fc0", tinta: "#2c0716", hondo: "#96265e" },
  { color: "#b79cff", tinta: "#1a0d36", hondo: "#533a9f" },
  { color: "#5fd4d4", tinta: "#062222", hondo: "#1b7272" },
  { color: "#ff9466", tinta: "#2a1206", hondo: "#a13c17" },
  { color: "#c9d1da", tinta: "#14181d", hondo: "#4c5866" },
] as const;

export const butaca = (seat: number) => BUTACAS[((seat % BUTACAS.length) + BUTACAS.length) % BUTACAS.length]!;

const wrap = (critter: number) => ((critter % CRITTER_COUNT) + CRITTER_COUNT) % CRITTER_COUNT;

/** The drawings the page uses, once: every `Monstruito` on it points here. */
export const Elenco = ({ critters }: { critters: readonly number[] }) => (
  <svg aria-hidden="true" width="0" height="0" className="absolute">
    <defs>
      <clipPath id="mon-corte">
        <path d="M-10-10H110V54H94A44 44 0 0 1 6 54H-10Z" />
      </clipPath>
      {[...new Set(critters.map(wrap))].flatMap((critter) =>
        (["n", "ok", "no"] as const).map((gesto) => (
          <symbol key={`${critter}${gesto}`} id={`mon-${critter}${gesto}`} viewBox="0 0 100 100" overflow="visible">
            <g fill="none" dangerouslySetInnerHTML={{ __html: CRITTERS[critter]![gesto] }} />
          </symbol>
        )),
      )}
    </defs>
  </svg>
);

/** `busto`: without the round background, for seats and the podium. */
export const Monstruito = ({
  critter,
  seat,
  gesto = "n",
  size,
  busto = false,
  className,
  style,
}: {
  critter: number;
  seat: number;
  gesto?: Gesto;
  size?: number | string;
  busto?: boolean;
  className?: string;
  style?: CSSProperties;
}) => {
  const tono = butaca(seat);
  const id = `#mon-${wrap(critter)}${gesto}`;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn("jg-mon", className)}
      data-gesto={gesto}
      style={{ width: size, height: size, color: tono.color, ...style }}
    >
      {busto ? (
        <use href={id} />
      ) : (
        <>
          <circle cx="50" cy="54" r="44" fill={tono.hondo} />
          <g clipPath="url(#mon-corte)">
            <use href={id} />
          </g>
        </>
      )}
    </svg>
  );
};
