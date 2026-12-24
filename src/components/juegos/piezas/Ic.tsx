import { cn } from "@/lib/cn";

const PATHS = {
  mas: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  menos: "M12 5v14M5.5 12.5 12 19l6.5-6.5",
  sig: "M5 12h14M12.5 5.5 19 12l-6.5 6.5",
  atras: "M15 5l-7 7 7 7",
  ok: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  tv: "M4 5h16v12H4zM8 21h8M12 17v4",
  revolver: "M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
  deshacer: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  salta: "M5 4l10 8-10 8zM19 5v14",
  guarda: "M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z",
  busca: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16 16l4.5 4.5",
  share: "M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8",
  baja: "M6 9l6 6 6-6",
  copia: "M9 9h11v11H9zM5 15H4V4h11v1",
  suena: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  mudo: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  engrane:
    "M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  // The version 2 extras of Mayor o menor en grupo (FIL-I97).
  cambio: "M4 8h14l-3.5-3.5M20 16H6l3.5 3.5",
  reto: "M12 3.5a5.5 5.5 0 0 0-5.5 5.5v4L4.5 16.5h15L17.5 13V9A5.5 5.5 0 0 0 12 3.5zM10 19.5a2 2 0 0 0 4 0",
  camara: "M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 10.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  duda: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM9.7 9.7a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7M12 16.4v.3",
  // One per category of Mayor o menor en grupo.
  taquilla: "M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM14 5v14",
  presupuesto: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  duracion: "M12 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM12 9v4l2.5 2M9 2h6",
  oscares: "M6 9a6 6 0 0 0 12 0V3H6zM6 5H3.5a2.5 2.5 0 0 0 0 5H6M18 5h2.5a2.5 2.5 0 0 1 0 5H18M12 15v4M8 21h8",
  nominaciones: "M12 3l2 4.1 4.5.6-3.3 3.2.8 4.5L12 13.2l-4 2.2.8-4.5L5.5 7.7 10 7.1zM8 21l4-3 4 3",
  imdb: "M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.5L12 16l-5 2.9 1.2-5.5L4 9.6l5.6-.6z",
  actores: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0",
  estreno: "M4 5h16v15H4zM4 10h16M8 2.5v4M16 2.5v4",
} as const;

export type IcName = keyof typeof PATHS;

/** The games' icons, sized over the board (`--p`). */
export const Ic = ({ name, size = 20, className }: { name: IcName; size?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("jg-ic", className)} style={{ width: `calc(var(--p) * ${size})`, height: `calc(var(--p) * ${size})` }}>
    <path d={PATHS[name]} />
  </svg>
);
