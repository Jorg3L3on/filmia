import { ERAS } from "@/lib/para-ti/rank";

/** «Años 90», «2010s», «Clásicos» (FIL-I61). */
export const eraName = (id: string) => {
  const era = ERAS.find((item) => item.id === id);
  if (!era) return "";
  if (era.id === "clasicos") return "Clásicos";
  return era.id === "1990s" ? "Años 90" : era.label;
};

/** «Hasta 90 min», «Hasta 2 h». */
export const runtimeLabel = (minutes: number) => `Hasta ${minutes === 120 ? "2 h" : `${minutes} min`}`;
