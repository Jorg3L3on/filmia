"use client";

import { usePathname } from "next/navigation";
import { useCambio } from "@/components/cine/Cambio";
import type { CarteleraOrder } from "@/lib/cine-core";
import { cn } from "@/lib/cn";
import { focusRing } from "@/lib/ui";

const OPTIONS: { value: CarteleraOrder; label: string }[] = [
  { value: "recientes", label: "Recientes" },
  { value: "populares", label: "Populares" },
];

/** Segmented Recientes / Populares (FIL-I23-5): `?orden=` on the URL, so the order survives a reload. */
export const CarteleraOrderToggle = ({ order }: { order: CarteleraOrder }) => {
  const { shown, go } = useCambio(order);
  const pathname = usePathname();
  return (
    <div role="group" aria-label="Orden" className="vidrio inline-flex shrink-0">
      {OPTIONS.map((option) => {
        const chosen = shown === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={chosen}
            onClick={() => go(option.value, option.value === "recientes" ? pathname : `${pathname}?orden=${option.value}`)}
            className={cn("h-11 rounded-full px-[18px] text-sm font-semibold", chosen ? "vidrio vidrio-elegido" : "text-[#e6e9ec]", focusRing)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};
