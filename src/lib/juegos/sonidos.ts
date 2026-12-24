/**
 * The games' sounds (FIL-I96), made on the device with Web Audio: no files. Everything goes through
 * one compressor, so nothing clips however many sounds overlap. Browser only; each call is a no-op
 * when audio is unavailable (the caller checks the «Sonido» switch).
 */

type NotaOpts = { tipo?: OscillatorType; ata?: number; a?: number; en?: number; lp?: number; lpa?: number; eco?: number };
type SoploOpts = { tipo?: BiquadFilterType; ata?: number; a?: number; f?: number; q?: number; eco?: number };
type Animo = "n" | "ok" | "no" | "risa";

/** What each sound needs. `k`, `x` and `rivales` are seats: each has its own voice and tune. */
export type Sonidos = {
  toque: Record<string, never>;
  categoria: Record<string, never>;
  turno: { k: number };
  latido: { secs: number; racha: number };
  subida: { d: number };
  cuenta: { r: number };
  acierto: { paso: number; k: number };
  fallo: { k: number; boletos?: number; rivales?: number[] };
  sigo: { racha: number };
  boleto: { j: number };
  rebase: { k: number; x: number };
  lider: { k: number };
  robo: Record<string, never>;
  puesto: { l: number; k: number };
  redoble: { d: number };
  final: { k: number };
  /** Version 2 of the group game (FIL-I97). `n`: how many kernels pop; `j`: which award of the night. */
  palomitas: { n: number };
  rebote: Record<string, never>;
  quema: Record<string, never>;
  cambio: Record<string, never>;
  reto: Record<string, never>;
  dorada: Record<string, never>;
  foto: Record<string, never>;
  funcion: Record<string, never>;
  premio: { j: number };
};
export type Sonido = keyof Sonidos;
type Salida = { g: GainNode; r: GainNode };

const DO = 523.25;
const st = (n: number) => Math.pow(2, n / 12);
const seat = (k: number) => ((k % 9) + 9) % 9;
const VOCES = [196, 131, 165, 262, 311, 147, 220, 110, 247];
const TEMAS = [[0, 4, 7], [7, 4, 0], [0, 7, 12], [12, 7, 9], [4, 7, 12], [9, 7, 4], [2, 7, 9], [0, 2, 7], [12, 9, 7]];
/** [delay, length, from, to] of each syllable, over the voice's pitch. */
const SILABAS: Record<Animo, number[][]> = {
  ok: [[0, 0.1, 1, 1.25], [0.13, 0.22, 1.35, 1.7]],
  no: [[0, 0.42, 1.15, 0.6]],
  risa: [[0, 0.07, 1.5, 1.35], [0.1, 0.07, 1.4, 1.25], [0.2, 0.09, 1.3, 1.1]],
  n: [[0, 0.16, 1, 1.3]],
};

/** The engine over any audio context: the page's, or an offline one in the check that measures it. */
export const crearMotor = (ctx: BaseAudioContext) => {
  const sala = ctx.createConvolver();
  const nivel = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  const vuelta = ctx.createGain();
  const rate = ctx.sampleRate;
  nivel.gain.value = 1.25;
  vuelta.gain.value = 0.5;
  comp.threshold.value = -14;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.16;
  const impulso = ctx.createBuffer(2, Math.floor(rate * 1.1), rate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulso.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3.4);
  }
  sala.buffer = impulso;
  sala.connect(vuelta).connect(nivel);
  nivel.connect(comp).connect(ctx.destination);
  const ruido = ctx.createBuffer(1, rate * 2, rate);
  const blanco = ruido.getChannelData(0);
  for (let i = 0; i < blanco.length; i += 1) blanco[i] = Math.random() * 2 - 1;

  const abre = (): Salida => {
    const g = ctx.createGain();
    const r = ctx.createGain();
    g.connect(nivel);
    r.connect(sala);
    return { g, r };
  };
  let grupo = abre();

  const env = (at: number, len: number, vol: number, ata = 0.006) => {
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + ata);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, ata + 0.02));
    return g;
  };
  const sal = (node: AudioNode, eco?: number) => {
    node.connect(grupo.g);
    if (!eco) return;
    const e = ctx.createGain();
    e.gain.value = eco;
    node.connect(e).connect(grupo.r);
  };
  const nota = (f: number, at: number, len: number, vol: number, o: NotaOpts = {}) => {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = env(at, len, vol, o.ata);
    osc.type = o.tipo ?? "sine";
    osc.frequency.setValueAtTime(f, t);
    if (o.a) osc.frequency.exponentialRampToValueAtTime(o.a, t + (o.en ?? len));
    let node: AudioNode = osc;
    if (o.lp) {
      const q = ctx.createBiquadFilter();
      q.type = "lowpass";
      q.frequency.setValueAtTime(o.lp, t);
      if (o.lpa) q.frequency.exponentialRampToValueAtTime(o.lpa, t + len);
      osc.connect(q);
      node = q;
    }
    node.connect(g);
    sal(g, o.eco);
    osc.start(t);
    osc.stop(t + len + 0.05);
  };
  const soplo = (at: number, len: number, vol: number, o: SoploOpts = {}) => {
    const t = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    const q = ctx.createBiquadFilter();
    const g = env(at, len, vol, o.ata);
    source.buffer = ruido;
    source.loop = true;
    q.type = o.tipo ?? "bandpass";
    q.Q.value = o.q ?? 1;
    q.frequency.setValueAtTime(o.f ?? 1000, t);
    if (o.a) q.frequency.exponentialRampToValueAtTime(o.a, t + len);
    source.connect(q).connect(g);
    sal(g, o.eco);
    source.start(t, Math.random());
    source.stop(t + len + 0.05);
  };
  const bombo = (at: number, vol: number, f = 130) => {
    nota(f, at, 0.34, vol, { a: 42, en: 0.12, ata: 0.003 });
    soplo(at, 0.03, vol * 0.4, { f: 1800, ata: 0.002 });
  };
  const caja = (at: number, vol: number) => {
    soplo(at, 0.09, vol, { f: 2100, q: 0.7, ata: 0.002 });
    nota(190, at, 0.06, vol * 0.5, { tipo: "triangle", ata: 0.002 });
  };
  const madera = (f: number, at: number, vol: number, eco = 0.25) => {
    nota(f, at, 0.42, vol, { ata: 0.003, eco });
    nota(f * 3.98, at, 0.09, vol * 0.32, { ata: 0.002 });
  };
  const metal = (f: number, at: number, len: number, vol: number) => {
    nota(f, at, len, vol, { tipo: "sawtooth", lp: f * 1.6, lpa: f * 4, ata: 0.03, eco: 0.4 });
    nota(f * 1.004, at, len, vol * 0.7, { tipo: "sawtooth", lp: f * 3, ata: 0.035 });
  };
  const voz = (k: number, animo: Animo, at: number, vol = 0.2) => {
    const f0 = VOCES[seat(k)]!;
    const t = ctx.currentTime + at;
    const formantes = animo === "no" ? [[480, 5, 1], [900, 7, 0.6]] : [[760, 5, 1], [1500, 7, 0.6]];
    for (const [d, l, a, b] of SILABAS[animo] as [number, number, number, number][]) {
      const osc = ctx.createOscillator();
      const g = env(at + d, l, vol, 0.015);
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f0 * a, t + d);
      osc.frequency.exponentialRampToValueAtTime(f0 * b, t + d + l);
      for (const [f, q, v] of formantes as [number, number, number][]) {
        const band = ctx.createBiquadFilter();
        const m = ctx.createGain();
        band.type = "bandpass";
        band.frequency.value = f;
        band.Q.value = q;
        m.gain.value = v * 2.4;
        osc.connect(band).connect(m).connect(g);
      }
      sal(g, 0.15);
      osc.start(t + d);
      osc.stop(t + d + l + 0.05);
    }
  };
  const tema = (k: number, at: number, vol = 0.24, paso = 0.12) => TEMAS[seat(k)]!.forEach((n, j) => madera(DO * st(n), at + j * paso, vol));
  const aplauso = (at: number, len: number, vol: number) => {
    for (let i = 0; i < len * 46; i += 1) {
      const x = Math.random();
      soplo(at + x * len, 0.035, vol * (0.4 + Math.random() * 0.6) * (1 - x * 0.7), { f: 900 + Math.random() * 1500, q: 1.4, ata: 0.002, eco: 0.12 });
    }
    soplo(at, len, vol * 0.34, { f: 1100, q: 0.5, ata: 0.25, eco: 0.2 });
  };
  const redoble = (at: number, len: number, vol: number) => {
    for (let t = 0; t < len; ) {
      const x = t / len;
      caja(at + t, vol * (0.25 + x * 0.75));
      t += 0.075 - x * 0.03;
    }
    soplo(at, len, vol * 0.5, { f: 300, a: 3200, q: 2, ata: len * 0.9 });
  };

  const S: { [N in Sonido]: (o: Sonidos[N]) => void } = {
    toque: () => madera(392, 0, 0.3, 0.05),
    categoria: () => {
      // The projector starts.
      for (let i = 0; i < 9; i += 1) soplo(i * 0.055, 0.018, 0.16, { f: 3200, q: 3, ata: 0.002 });
      bombo(0.52, 0.5);
      for (const n of [0, 7, 12, 16]) metal(130.8 * st(n), 0.52, 0.95, 0.06);
    },
    turno: ({ k }) => {
      bombo(0, 0.5);
      soplo(0, 0.16, 0.1, { f: 600, a: 2600, ata: 0.08 });
      tema(k, 0.14);
      voz(k, "n", 0.56, 0.2);
    },
    latido: ({ secs, racha }) => {
      // A heart, louder with the pot; two notes per second at the end.
      const r = Math.min(racha, 5);
      bombo(0, 0.3 + r * 0.05, 90);
      bombo(0.19, 0.18 + r * 0.04, 78);
      if (r >= 2) soplo(0.5, 0.03, 0.05 + r * 0.012, { f: 7000, tipo: "highpass", ata: 0.002 });
      if (secs > 3) return;
      const f = DO * st([12, 9, 7, 4][secs] ?? 7);
      madera(f, 0, 0.22, 0.1);
      madera(f, 0.5, 0.16, 0.1);
    },
    subida: ({ d }) => redoble(0, d, 0.26),
    cuenta: ({ r }) => nota(260 * Math.pow(2, Math.min(r, 1.6) * 1.5), 0, 0.06, 0.4, { tipo: "triangle", ata: 0.002 }),
    acierto: ({ paso, k }) => {
      const p = st(Math.min(Math.max(paso, 1) - 1, 12));
      bombo(0, 0.7);
      soplo(0, 0.5, 0.12, { f: 5200, tipo: "highpass", ata: 0.003, eco: 0.4 });
      [0, 4, 7, 12].forEach((n, j) => madera(DO * p * st(n), 0.03 + j * 0.065, 0.22));
      for (const n of [0, 4, 7]) metal((DO / 2) * p * st(n), 0.03, 0.55, 0.045);
      voz(k, "ok", 0.3, 0.2);
    },
    fallo: ({ k, boletos = 0, rivales = [] }) => {
      bombo(0, 0.95, 100);
      soplo(0, 0.3, 0.26, { f: 700, a: 160, eco: 0.3 });
      [[233, 0], [220, 0.24], [196, 0.48]].forEach(([f, d], j) => metal(f!, 0.08 + d!, j === 2 ? 0.7 : 0.22, 0.14));
      for (let i = 0; i < Math.min(boletos, 4); i += 1) soplo(0.12 + i * 0.09, 0.08, 0.14, { f: 2600, a: 900, q: 1.5, ata: 0.004 });
      voz(k, "no", 0.3, 0.2);
      rivales.slice(0, 2).forEach((each, j) => voz(each, "risa", 0.95 + j * 0.16, 0.11));
    },
    sigo: ({ racha }) => {
      soplo(0, 0.3, 0.16, { f: 400, a: 3400, q: 1.6, ata: 0.2 });
      madera(DO * st(Math.min(racha, 12)), 0.22, 0.2);
    },
    boleto: ({ j }) => {
      const n = [0, 2, 4, 7, 9][j % 5]! + 12 * Math.floor(j / 5);
      madera(DO * st(Math.min(n, 26)), 0, 0.34, 0.2);
      soplo(0, 0.02, 0.16, { f: 4200, ata: 0.002 });
    },
    rebase: ({ k, x }) => {
      soplo(0, 0.26, 0.24, { f: 500, a: 4200, q: 1.2, ata: 0.12, eco: 0.2 });
      bombo(0.2, 0.55);
      madera(DO * 2, 0.2, 0.2);
      voz(k, "ok", 0.22, 0.18);
      voz(x, "no", 0.42, 0.13);
    },
    lider: ({ k }) => {
      [[0, 0], [0, 0.11], [0, 0.2], [7, 0.31]].forEach(([n, d], j) => {
        metal(261.6 * st(n!), d!, j === 3 ? 0.8 : 0.1, 0.1);
        metal(329.6 * st(n!), d!, j === 3 ? 0.8 : 0.1, 0.07);
      });
      bombo(0.31, 0.6);
      tema(k, 0.5, 0.16, 0.09);
    },
    robo: () => {
      for (let i = 0; i < 3; i += 1) {
        metal(207.65, i * 0.16, 0.1, 0.1);
        metal(293.66, i * 0.16, 0.1, 0.08);
      }
      soplo(0.4, 0.5, 0.2, { f: 300, a: 5200, q: 2, ata: 0.42 });
      bombo(0.92, 0.8);
      metal(146.8, 0.92, 0.7, 0.12);
    },
    puesto: ({ l, k }) => {
      bombo(0, 0.95, 120);
      caja(0.01, 0.24);
      for (const n of [0, 7]) metal(130.8 * st(n + (l === 2 ? 5 : 0)), 0.02, 0.5, 0.08);
      voz(k, "ok", 0.3, 0.18);
    },
    redoble: ({ d }) => redoble(0, d, 0.34),
    palomitas: ({ n }) => {
      // Kernels going off: a dry crack and a small round note each, never on a grid.
      const count = Math.max(1, Math.min(n, 12));
      for (let i = 0; i < count; i += 1) {
        const at = i === 0 ? 0 : 0.03 + Math.random() * 0.34;
        const f = 520 + Math.random() * 520;
        soplo(at, 0.028, 0.2, { f: 1700 + Math.random() * 1600, q: 2.4, ata: 0.001, eco: 0.1 });
        nota(f, at, 0.07, 0.13, { a: f * 1.5, en: 0.04, ata: 0.002 });
      }
    },
    rebote: () => {
      // A spring: the pot bounces to whoever follows.
      nota(150, 0, 0.42, 0.34, { a: 520, en: 0.3, tipo: "triangle", ata: 0.004, eco: 0.15 });
      nota(300, 0.02, 0.4, 0.12, { a: 1040, en: 0.3, ata: 0.004 });
      [0.3, 0.43, 0.53, 0.6].forEach((at, j) => nota(520 * st(j * 2), at, 0.1, 0.2 - j * 0.03, { a: 420 * st(j * 2), tipo: "triangle", ata: 0.003 }));
      bombo(0.7, 0.7);
      for (const n of [0, 7]) metal(196 * st(n), 0.7, 0.5, 0.09);
    },
    quema: () => {
      // The pot nobody took, gone in smoke.
      soplo(0, 0.9, 0.24, { f: 5200, a: 380, q: 0.8, ata: 0.02, eco: 0.3 });
      for (let i = 0; i < 6; i += 1) soplo(0.08 + Math.random() * 0.5, 0.02, 0.1, { f: 2400 + Math.random() * 2000, q: 3, ata: 0.001 });
      nota(110, 0.05, 0.6, 0.3, { a: 55, en: 0.5, ata: 0.01 });
    },
    cambio: () => {
      // A card flipped for another.
      soplo(0, 0.16, 0.2, { f: 900, a: 4200, q: 1.4, ata: 0.1 });
      soplo(0.17, 0.03, 0.22, { f: 2600, q: 2, ata: 0.002 });
      madera(DO * st(7), 0.18, 0.22);
      madera(DO * st(12), 0.27, 0.2);
    },
    reto: () => {
      // The ring bell, twice.
      for (const at of [0, 0.22]) {
        for (const [m, v] of [[1, 0.2], [2.76, 0.1], [5.4, 0.05], [8.93, 0.025]] as const) nota(620 * m, at, 1.1, v, { ata: 0.002, eco: 0.35 });
        soplo(at, 0.02, 0.18, { f: 3600, q: 1.5, ata: 0.001 });
      }
      bombo(0.44, 0.6, 110);
    },
    dorada: () => {
      // Gold: a quick run up, left ringing.
      [0, 4, 7, 12, 16, 19, 24].forEach((n, j) => nota(DO * 2 * st(n), j * 0.055, 0.5, 0.11, { tipo: "triangle", ata: 0.003, eco: 0.5 }));
      soplo(0.1, 0.7, 0.07, { f: 7800, tipo: "highpass", ata: 0.2, eco: 0.5 });
      for (const n of [0, 7]) metal(261.6 * st(n), 0.38, 0.7, 0.05);
    },
    foto: () => {
      // The shutter, and the flash charging back.
      soplo(0, 0.022, 0.34, { f: 3400, q: 1.2, ata: 0.001 });
      soplo(0.07, 0.03, 0.26, { f: 1900, q: 1.2, ata: 0.001 });
      nota(2400, 0.1, 0.55, 0.05, { a: 6200, en: 0.5, ata: 0.05, eco: 0.3 });
      bombo(0.07, 0.4, 95);
    },
    funcion: () => {
      // The last reel: a roll into the full band.
      redoble(0, 0.7, 0.3);
      bombo(0.72, 0.95);
      [[0, 0.72], [0, 0.9], [5, 1.02], [7, 1.2]].forEach(([n, d], j) => {
        for (const m of [0, 4, 7]) metal(196 * st(n! + m), d!, j === 3 ? 1.3 : 0.14, m === 0 ? 0.1 : 0.06);
      });
      bombo(1.2, 0.85);
      soplo(1.2, 1.2, 0.16, { f: 5000, tipo: "highpass", ata: 0.004, eco: 0.5 });
    },
    premio: ({ j }) => {
      const p = st([0, 2, 4, 7][j % 4]!);
      bombo(0, 0.5);
      [0, 7, 12].forEach((n, i) => madera(DO * p * st(n), 0.02 + i * 0.07, 0.2));
      soplo(0.02, 0.4, 0.07, { f: 6400, tipo: "highpass", ata: 0.003, eco: 0.4 });
    },
    final: ({ k }) => {
      bombo(0, 0.95);
      soplo(0, 1.3, 0.2, { f: 4600, tipo: "highpass", ata: 0.003, eco: 0.5 });
      [[0, 0], [4, 0.15], [7, 0.3], [12, 0.45]].forEach(([n, d], j) => {
        metal(261.6 * st(n!), d!, j === 3 ? 1.3 : 0.16, 0.11);
        if (j === 3) for (const m of [4, 7]) metal(261.6 * st(m), d!, 1.3, 0.07);
      });
      bombo(0.45, 0.8);
      tema(k, 1, 0.2);
      voz(k, "ok", 0.7, 0.2);
      aplauso(0.5, 3, 0.13);
    },
  };

  /** What `calla` can cut: everything but the short count and ticket notes. */
  const vivos: Salida[] = [];
  return {
    toca: <N extends Sonido>(nombre: N, opciones: Sonidos[N]) => {
      const salida = abre();
      grupo = salida;
      if (nombre !== "cuenta" && nombre !== "boleto") vivos.push(salida);
      S[nombre](opciones);
      setTimeout(() => {
        salida.g.disconnect();
        salida.r.disconnect();
        const at = vivos.indexOf(salida);
        if (at >= 0) vivos.splice(at, 1);
      }, 6000);
    },
    calla: (ms = 60) => {
      const t = ctx.currentTime;
      for (const { g, r } of vivos.splice(0))
        for (const { gain } of [g, r]) {
          gain.setValueAtTime(gain.value, t);
          gain.linearRampToValueAtTime(0.0001, t + ms / 1000);
        }
    },
  };
};

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };
let abierto: { ctx: AudioContext; motor: ReturnType<typeof crearMotor> } | null = null;

const motor = () => {
  if (typeof window === "undefined") return null;
  if (!abierto) {
    const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      abierto = { ctx, motor: crearMotor(ctx) };
    } catch {
      return null;
    }
  }
  // Browsers start it suspended until a tap; every sound follows one.
  if (abierto.ctx.state === "suspended") void abierto.ctx.resume().catch(() => undefined);
  return abierto.motor;
};

/** A sound with what it needs: `suena("toque")`, `suena("boleto", { j: 2 })`. */
export type SuenaArgs = { [N in Sonido]: Sonidos[N] extends Record<string, never> ? [N] : [N, Sonidos[N]] }[Sonido];
export const suena = (...[nombre, opciones]: SuenaArgs) => motor()?.toca(nombre, (opciones ?? {}) as Sonidos[typeof nombre]);

/** Cuts what is still sounding (the silence before a number lands). */
export const calla = (ms?: number) => abierto?.motor.calla(ms);
