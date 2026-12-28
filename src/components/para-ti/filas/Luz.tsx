"use client";

import { useState, type CSSProperties } from "react";

const COLOR = /^\d{1,3} \d{1,3} \d{1,3}$/;
const FRIA = "96 110 128";

/** The room's light: the colour of the row on screen, two layers that cross-fade. */
export const Luz = ({ color }: { color: string | null }) => {
  const wanted = color && COLOR.test(color) ? color : null;
  const [capas, setCapas] = useState({ a: wanted ?? FRIA, b: wanted ?? FRIA, slot: 0 });
  // A row without a colour keeps the light of the one before.
  if (wanted && wanted !== (capas.slot === 0 ? capas.a : capas.b)) setCapas(capas.slot === 0 ? { ...capas, b: wanted, slot: 1 } : { ...capas, a: wanted, slot: 0 });
  return (
    <div className="fl-luz" aria-hidden="true">
      <span className={capas.slot === 0 ? "is-on" : undefined} style={{ "--luz": capas.a } as CSSProperties} />
      <span className={capas.slot === 1 ? "is-on" : undefined} style={{ "--luz": capas.b } as CSSProperties} />
    </div>
  );
};
