"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePlayClock } from "@/components/juegos/usePlayClock";
import { cn } from "@/lib/cn";
import { leerCaida, planCaida, valorCaida, type CaidaFase } from "@/lib/juegos/caida";
import { isUrgent, ringFraction, secondsLeft } from "@/lib/juegos/timer-ring";

/** The pieces every game shares (FIL-I96, board «Piezas comunes»). */

/** `n` pixels of the drawn board. */
export const u = (n: number) => `calc(var(--p) * ${Math.round(n * 100) / 100})`;

/** The biggest size, up to `max`, at which `text` fits in `width` on one line. */
export const cabe = (text: string, max: number, width: number, perChar = 0.52) => ({ fontSize: u(Math.min(max, width / Math.max(1, text.length * perChar))) }) as CSSProperties;

/** «16 nominaciones»: the number big, its unit small; «$1,446 M» and «Ninguno» stay whole. */
export const Cifra = ({ children }: { children: string }) => {
  const words = children.split(" ");
  const numbered = /\d/.test(children);
  return (
    <span className="jg-cifra">
      {words.map((word, index) => (
        <span key={index}>
          {index > 0 ? " " : null}
          {numbered && word !== "M" && !/\d/.test(word) ? <small>{word}</small> : word}
        </span>
      ))}
    </span>
  );
};

export type BoletoTono = "ganado" | "ahora" | "sigue" | "perdido" | "gastado" | "vale";
/** `calor` (1…6): how far up the turn's ladder it is, hotter each step. `oro`: a golden question, worth double. */
export const Boleto = ({
  tono = "ganado",
  calor,
  oro,
  children,
  className,
  style,
}: {
  tono?: BoletoTono;
  calor?: number;
  oro?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) => (
  <li className={cn("jg-bo", tono === "perdido" && "jg-cayo", className)} data-tono={tono} data-calor={calor} data-oro={oro ? "true" : undefined} style={style}>
    {children}
  </li>
);

/** Where each kernel of the heap sits over the bucket (a 100 × 100 box), in the order they pop: three per level. */
const GRANOS: readonly (readonly [number, number])[] = [
  [42, 37], [50, 36], [58, 37],
  [34, 38], [66, 38], [46, 30],
  [54, 30], [38, 31], [62, 31],
  [50, 24], [42, 24], [58, 24],
  [46, 18], [54, 18], [50, 12],
  [29, 33], [71, 33], [36, 23],
];
const GRANO = "M-4.2 1.2a3 3 0 0 1 .9-5.2a3.6 3.6 0 0 1 6.6 0a3 3 0 0 1 .9 5.2a3.3 3.3 0 0 1-4.2 2.1a3.3 3.3 0 0 1-4.2-2.1z";
/** Where the kernels of a hit fly to, in board pixels: [x, top of the arc, how far they turn]. */
const CHISPAS: readonly (readonly [number, number, number])[] = [
  [-92, -74, -200], [-64, -108, 160], [-36, -128, -120], [-12, -140, 240], [14, -136, -260], [40, -122, 140],
  [66, -100, -180], [94, -70, 220], [-112, -40, 120], [112, -38, -140], [-50, -84, 300], [52, -86, -300],
];

/** The pot as a popcorn bucket: fuller with every level, tipped over when the pot drops. */
export const Palomitas = ({ nivel, volcado }: { nivel: number; volcado?: boolean }) => (
  <svg className="jg-bote" viewBox="0 0 100 100" aria-hidden="true" data-volcado={volcado ? "true" : undefined}>
    <g className="jg-bote-todo">
      {GRANOS.slice(0, Math.max(0, Math.min(6, Math.round(nivel))) * 3).map(([x, y], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${(index * 47) % 360})`}>
          <path className="jg-grano" d={GRANO} style={{ "--i": index } as CSSProperties} />
        </g>
      ))}
      <path className="jg-bote-vaso" d="M26 41h48l-7 47H33z" />
      <path className="jg-bote-raya" d="M26 41h8.6l3 47H33zM45.6 41h8.8l-1.6 47h-5.6zM65.4 41H74l-7 47h-4.6z" />
      <rect className="jg-bote-borde" x="23.5" y="37.5" width="53" height="6.5" rx="3" />
    </g>
  </svg>
);

const RADIUS = 45;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export type RelojInput = {
  seconds: number;
  resetKey: string;
  paused?: boolean;
  onDone?: () => void;
  onSecond?: (left: number) => void;
  onUrgent?: (urgent: boolean) => void;
  startElapsedMs?: number;
};

/**
 * The pot and the clock in one round: the ring empties, turns red in the last 3 s, and the whole piece
 * beats once per second. `calor` (0…6) is the glow of a growing pot. Without `reloj` only the pot shows.
 */
export const Medidor = ({
  valor,
  label,
  tono,
  calor = 0,
  late,
  reloj,
  acerto,
  palomitas,
  etiqueta,
  className,
}: {
  valor: ReactNode;
  label: string;
  tono?: "perdido" | "ganado";
  calor?: number;
  late?: "sigue" | "rapido";
  reloj?: RelojInput | null;
  /** Draws the green ring that opens on a hit. */
  acerto?: boolean;
  /** The pot is a popcorn bucket (FIL-I97): `nivel` 0…6 fills it, `volcado` tips it over; a hit pops kernels out. */
  palomitas?: { nivel: number; volcado?: boolean } | null;
  /** With `palomitas`: the words on the small tag under the bucket (the clock's seconds take its place while it runs). */
  etiqueta?: string | null;
  className?: string;
}) => {
  const seconds = reloj?.seconds ?? 0;
  const ms = usePlayClock({
    seconds,
    resetKey: reloj?.resetKey ?? "",
    paused: reloj?.paused,
    onDone: reloj?.onDone,
    onSecond: reloj?.onSecond,
    startElapsedMs: reloj?.startElapsedMs,
  });
  const running = seconds > 0;
  const urgent = running && isUrgent(ms, seconds);
  const left = secondsLeft(ms, seconds);
  const told = useRef(reloj?.onUrgent);
  useEffect(() => {
    told.current = reloj?.onUrgent;
  });
  useEffect(() => told.current?.(urgent), [urgent]);
  return (
    <div
      className={cn("jg-medidor", palomitas && "jg-medidor--bote", className)}
      role="img"
      aria-label={`${typeof valor === "number" || typeof valor === "string" ? valor : ""} ${label}`}
      data-bote=""
      data-grupo="bote"
      data-tono={tono}
      data-urgente={urgent ? "true" : undefined}
      data-late={running ? (left === seconds || reloj?.paused ? undefined : left % 2 ? "a" : "b") : late}
      style={{ "--calor": calor } as CSSProperties}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} />
        {running ? (
          <circle
            className="jg-medidor-arco"
            cx="50"
            cy="50"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - ringFraction(ms, seconds))}
            data-grupo="reloj"
          />
        ) : null}
      </svg>
      {palomitas ? <Palomitas nivel={palomitas.nivel} volcado={palomitas.volcado} /> : null}
      {acerto ? <i className="jg-anillo" aria-hidden="true" /> : null}
      {acerto && palomitas
        ? CHISPAS.map(([x, y, giro], index) => (
            <i key={index} className="jg-chispa" aria-hidden="true" style={{ "--x": u(x), "--y": u(y), "--giro": `${giro}deg`, "--i": index } as CSSProperties} />
          ))
        : null}
      <b className="jg-sf jg-num" data-largo={String(valor).length >= 3 ? "true" : undefined}>
        {valor}
      </b>
      {palomitas ? (
        running ? null : etiqueta ? (
          <span>{etiqueta}</span>
        ) : null
      ) : (
        <span>{label}</span>
      )}
      {running ? (
        <em className="jg-num" aria-hidden="true" data-grupo="segundos">
          {left} s
        </em>
      ) : null}
    </div>
  );
};

/**
 * The hidden number climbing to the line. It sits at `--linea` and moves by itself: under the line
 * while it is lower, over it once it passes. `corre` false draws it where it ends.
 */
export const NumeroQueCae = ({
  shown,
  hidden,
  floor,
  corre,
  ritmo,
  format,
  tono,
  golpe,
  diferencia,
  onFase,
  onTic,
  onLanded,
}: {
  shown: number;
  hidden: number;
  floor?: number;
  corre: boolean;
  /** See `planCaida`. */
  ritmo?: number;
  format: (value: number) => string;
  tono?: "bien" | "mal";
  /** Lands with a bounce. */
  golpe?: boolean;
  diferencia?: string | null;
  onFase?: (fase: CaidaFase, totalMs: number) => void;
  onTic?: (r: number) => void;
  onLanded?: () => void;
}) => {
  const plan = planCaida(shown, hidden, floor, ritmo);
  const [now, setNow] = useState({ r: 0, fase: "sube" as CaidaFase });
  const calls = useRef({ onFase, onTic, onLanded });
  useEffect(() => {
    calls.current = { onFase, onTic, onLanded };
  });
  useEffect(() => {
    if (!corre) return;
    const fixed = planCaida(shown, hidden, floor, ritmo);
    const [t1, t2] = fixed.ms;
    const started = performance.now();
    let frame = 0;
    let last: CaidaFase | null = null;
    let tic = 0;
    const step = () => {
      const t = performance.now() - started;
      const reading = leerCaida(fixed, t);
      if (reading.fase !== last) {
        last = reading.fase;
        calls.current.onFase?.(reading.fase, t1 + t2);
      }
      if ((reading.fase === "sube" && t - tic > 48) || (reading.fase === "lenta" && t - tic > 48 + (110 * (t - t1)) / t2)) {
        tic = t;
        calls.current.onTic?.(reading.r);
      }
      setNow(reading);
      if (t < fixed.total) frame = requestAnimationFrame(step);
      else calls.current.onLanded?.();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [corre, shown, hidden, floor, ritmo]);

  const r = corre ? now.r : plan.r;
  const over = corre ? r > 1 : hidden > shown;
  return (
    <p
      className={cn("jg-cae jg-sf jg-num", golpe && "jg-golpe", corre && now.fase === "calla" && "jg-tiembla")}
      data-sobre={over ? "true" : undefined}
      data-tono={tono}
      style={{ "--k": corre ? (over ? Math.min(1, (r - 1) * 2) : 1 - r) : over ? 1 : 0 } as CSSProperties}
      aria-live="polite"
      data-grupo="valor"
    >
      {diferencia ? <span className="jg-diferencia">{diferencia}</span> : null}
      <Cifra>{format(corre ? valorCaida(plan, r) : hidden)}</Cifra>
    </p>
  );
};

/** A ticket flying from the pot to whoever keeps it. */
export const vuela = (root: HTMLElement | null, to: string) => {
  const from = root?.querySelector("[data-bote]");
  const target = root?.querySelector(`[data-ficha="${CSS.escape(to)}"]`);
  if (!root || !from || !target || typeof root.animate !== "function") return;
  const center = (element: Element) => {
    const box = element.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2] as const;
  };
  const [x, y] = center(from);
  const [tx, ty] = center(target);
  const ticket = document.createElement("i");
  ticket.className = "jg-vuelo";
  ticket.setAttribute("aria-hidden", "true");
  ticket.style.left = `${x}px`;
  ticket.style.top = `${y}px`;
  root.appendChild(ticket);
  const flight = ticket.animate(
    [
      { transform: "translate(-50%, -50%)" },
      { transform: `translate(-50%, -50%) translate(${(tx - x) * 0.45}px, ${(ty - y) * 0.6 - 40}px) rotate(150deg) scale(1.15)`, offset: 0.5 },
      { transform: `translate(-50%, -50%) translate(${tx - x}px, ${ty - y}px) rotate(340deg) scale(.5)` },
    ],
    { duration: 420, easing: "cubic-bezier(.4,0,.6,1)" },
  );
  flight.onfinish = flight.oncancel = () => ticket.remove();
  target.animate([{ scale: 1 }, { scale: 1.1 }, { scale: 1 }], { duration: 170, delay: 380 });
};

/** Hits over the line, misses under it. `total` draws the ones to come. */
export const Tira = ({ results, total, label, className }: { results: readonly boolean[]; total?: number; label: string; className?: string }) => (
  <div className={cn("jg-tira", className)} role="img" aria-label={label}>
    <ol aria-hidden="true">
      {Array.from({ length: Math.max(total ?? 0, results.length) }, (_, index) => (
        <li key={index} data-ok={index < results.length ? String(results[index]) : index === results.length ? "ahora" : "falta"} />
      ))}
    </ol>
  </div>
);

/** Two to four options of the same weight. */
export const Opciones = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; aria?: string }[];
  onChange: (value: T) => void;
}) => (
  <div role="radiogroup" aria-label={label} className="jg-opciones">
    {options.map((option) => (
      <button key={option.value} type="button" role="radio" aria-checked={option.value === value} aria-label={option.aria} onClick={() => onChange(option.value)} className="jg-press">
        {option.label}
      </button>
    ))}
  </div>
);

/** What a hit is worth now: the spent tickets struck out, the current one in gold (Detalle, Reparto). */
export const Escalera = ({ total, vale, className }: { total: number; vale: number; className?: string }) => (
  <ol className={cn("jg-escalera", className)} aria-label={`Si aciertas ahora ganas ${vale}`} data-vale={vale}>
    {Array.from({ length: total }, (_, index) => total - index).map((value) => (
      <Boleto key={`${value}${value > vale}`} tono={value > vale ? "gastado" : value === vale ? "ganado" : "vale"} className={value === vale ? "jg-golpe" : undefined}>
        {value}
      </Boleto>
    ))}
  </ol>
);

/** What it was not. */
export const Fallos = ({ names, extra }: { names: readonly string[]; extra?: string | null }) =>
  names.length === 0 && !extra ? null : (
    <ul className="jg-fallos" aria-label="Lo que no era">
      {names.map((name, index) => (
        <li key={`${name}-${index}`}>
          <s>{name}</s>
        </li>
      ))}
      {extra ? <li data-extra="">{extra}</li> : null}
    </ul>
  );

const COLORES = ["#ff7a45", "#8fb4ff", "#3dd68c", "#f2c14e", "#ff8fc0", "#b79cff", "#5fd4d4", "#ff9466"];
/** Confetti: fixed places, so it is the same on every render. */
export const Confeti = ({ count }: { count: number }) => (
  <div className="jg-confeti jg-lluvia" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <i
        key={index}
        style={{
          left: `${((index * 137.5 + 30) % 1000) / 10}%`,
          top: `${((index * 89.3) % 560) / 7.2}%`,
          background: COLORES[index % COLORES.length],
          transform: `rotate(${(index * 47) % 180}deg)`,
          animationDelay: `-${((index * 0.7) % 5).toFixed(1)}s`,
        }}
      />
    ))}
  </div>
);
