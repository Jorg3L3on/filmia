"use client";

import { useState } from "react";
import { olvidarSenal, olvidarSenales } from "@/app/actions/filas";
import { LineRow, Section } from "@/components/gusto/GustoScreen";
import { showToast } from "@/lib/toast";
import { TOAST_COPY } from "@/lib/toast-alerts";
import { buttonClass } from "@/lib/ui";

export type LineaParaTi = { key: string; name: string; said: string };

const actionClass = buttonClass({ variant: "secondary", size: "sm", className: "press-scale" });

/** «Tu gusto»: what they told Para ti's rows. One can be forgotten, or all of it. */
export const GustoParaTi = ({ lines }: { lines: LineaParaTi[] }) => {
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const shown = lines.filter((line) => !gone.has(line.key));

  const olvidar = async (keys: string[], work: () => Promise<{ ok: boolean }>) => {
    setGone((before) => new Set([...before, ...keys]));
    const result = await work().catch(() => null);
    if (result?.ok) return showToast({ title: "Olvidado", description: "Para ti lo toma en cuenta en tus próximas filas." });
    setGone((before) => new Set([...before].filter((key) => !keys.includes(key))));
    showToast({ title: TOAST_COPY.couldNotSave, description: TOAST_COPY.retryHint, variant: "error" });
  };

  return (
    <Section
      id="gusto-para-ti"
      title="Lo que le dijiste a Para ti"
      empty="Nada por ahora. En Para ti, toca ··· en una fila para pedir más, menos o que descanse."
      aside={
        shown.length > 1 ? (
          <button type="button" className={`${actionClass} shrink-0 whitespace-nowrap`} onClick={() => void olvidar(shown.map((line) => line.key), olvidarSenales)}>
            Olvidar todo
          </button>
        ) : null
      }
    >
      {shown.map((line) => (
        <LineRow key={line.key} name={line.name} evidence={line.said}>
          <button type="button" className={actionClass} aria-label={`Olvidar: ${line.name}`} onClick={() => void olvidar([line.key], () => olvidarSenal(line.key))}>
            Olvidar
          </button>
        </LineRow>
      ))}
    </Section>
  );
};
