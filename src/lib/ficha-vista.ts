/** La ficha de una película ya vista cambia de orden (FIL-IDEA59). Series y no vistas quedan como hoy. */
export const isYaLaViste = (title: { kind: string; watchedAt: unknown }): boolean =>
  title.kind === "MOVIE" && Boolean(title.watchedAt);

export const YA_LA_VISTE_SECTIONS = [
  { id: "tu-funcion", label: "Tu función" },
  { id: "tu-contra-la-critica", label: "Tú contra la crítica" },
  { id: "ya-los-conocias", label: "Ya los conocías" },
  { id: "los-tuyos", label: "Los tuyos" },
  { id: "lo-que-sigue", label: "Lo que sigue" },
  { id: "si-te-gusto", label: "Si te gustó" },
] as const;
