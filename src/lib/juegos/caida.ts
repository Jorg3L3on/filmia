/**
 * How the hidden number comes up to the line (FIL-I96): fast to 80 % of the shown one, slower the
 * closer the two are, a silence right under the line, and the drop. Pure: `r` is the number measured
 * from `floor` (0) to the shown one (1), so 1 is the line itself.
 */

export type Caida = { floor: number; shown: number; hidden: number; r: number; fast: number; slow: number; ms: [number, number, number, number]; total: number };
export type CaidaFase = "sube" | "lenta" | "calla" | "cae";

const FAST_MS = 900;
const SILENCE_MS = 480;
const DROP_MS = 320;

/** `ritmo` scales the whole climb: 1 is the drama of a room, less is a person playing alone. */
export const planCaida = (shown: number, hidden: number, floor = 0, ritmo = 1): Caida => {
  // The line needs height to climb: a shown «0» (Ninguno) starts one gap below.
  const base = shown > floor ? Math.min(floor, hidden) : shown - Math.max(1, Math.abs(hidden - shown));
  const r = (hidden - base) / (shown - base);
  const fast = Math.min(r, 0.8);
  const slow = Math.min(r, 0.985);
  const close = Math.min(1, r) / Math.max(1, r);
  const ms = [FAST_MS, slow > fast ? 600 + 1500 * close * close : 0, SILENCE_MS, r > slow ? DROP_MS : 0].map((each) => each * ritmo) as Caida["ms"];
  return { floor: base, shown, hidden, r, fast, slow, ms, total: ms[0] + ms[1] + ms[2] + ms[3] };
};

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 2);

export const leerCaida = (plan: Caida, t: number): { r: number; fase: CaidaFase } => {
  const [t1, t2, t3, t4] = plan.ms;
  if (t < t1) return { r: plan.fast * ease(t / t1), fase: "sube" };
  if (t < t1 + t2) return { r: plan.fast + (plan.slow - plan.fast) * ease((t - t1) / t2), fase: "lenta" };
  if (t < t1 + t2 + t3) return { r: plan.slow, fase: "calla" };
  return { r: plan.slow + (plan.r - plan.slow) * Math.min(1, (t - t1 - t2 - t3) / Math.max(t4, 1)), fase: "cae" };
};

export const valorCaida = (plan: Caida, r: number) => plan.floor + r * (plan.shown - plan.floor);
