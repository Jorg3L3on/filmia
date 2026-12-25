import type { CSSProperties } from "react";
import { butaca } from "@/components/juegos/monstruitos/Monstruito";
import "@/components/juegos/cristal.css";

/** Paper in the colors of the seats, falling once over a final. Drawn only where motion is welcome. */
export const Confeti = () => (
  <div className="cr-confeti" aria-hidden="true">
    {Array.from({ length: 40 }, (_, index) => (
      <i
        key={index}
        style={
          {
            left: `${(index * 37 + 11) % 100}%`,
            background: index % 5 === 4 ? "#fff" : butaca(index).color,
            animationDelay: `${500 + ((index * 53) % 1100)}ms`,
            "--cr-x": `calc(var(--p) * ${((index * 29) % 140) - 70})`,
            "--cr-giro": `${220 + ((index * 71) % 420)}deg`,
          } as CSSProperties
        }
      />
    ))}
  </div>
);

/** How long a screen holds its breath before it says who got it right. */
export const PAUSA = { "--cr-espera": "600ms" } as CSSProperties;
