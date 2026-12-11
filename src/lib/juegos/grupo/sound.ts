/**
 * Mayor o menor en grupo's sounds (FIL-I70-5): made on the device with Web Audio, no files. Short
 * and soft, so they work through a TV's speakers without startling anyone. Browser only; every
 * call is a no-op when audio is unavailable or the host turned «Sonido» off (the caller checks).
 */

export type GrupoSound = "tick" | "countdown" | "hit" | "miss" | "category" | "podium" | "bank" | "steal";

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let context: AudioContext | null = null;

const audio = () => {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  // Browsers start it suspended until a tap; every sound follows one.
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
};

const tone = (ctx: AudioContext, input: { freq: number; at: number; length: number; gain: number; type?: OscillatorType; slideTo?: number }) => {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + input.at;
  osc.type = input.type ?? "sine";
  osc.frequency.setValueAtTime(input.freq, start);
  if (input.slideTo) osc.frequency.exponentialRampToValueAtTime(input.slideTo, start + input.length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(input.gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + input.length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + input.length + 0.02);
};

/** `step`: the hit's place in the turn (FIL-I71-3); each one sounds a semitone higher, up to an octave. */
export const playGrupoSound = (sound: GrupoSound, step = 1) => {
  const ctx = audio();
  if (!ctx) return;
  const lift = Math.pow(2, Math.min(Math.max(step - 1, 0), 12) / 12);
  switch (sound) {
    case "tick":
      tone(ctx, { freq: 1320, at: 0, length: 0.035, gain: 0.04, type: "triangle" });
      break;
    case "countdown":
      // The clock's last seconds: a dry, clearly audible tick.
      tone(ctx, { freq: 880, at: 0, length: 0.07, gain: 0.1, type: "square" });
      break;
    case "hit":
      // A rising major third and fifth.
      tone(ctx, { freq: 659.25 * lift, at: 0, length: 0.16, gain: 0.14, type: "triangle" });
      tone(ctx, { freq: 830.61 * lift, at: 0.08, length: 0.18, gain: 0.12, type: "triangle" });
      tone(ctx, { freq: 987.77 * lift, at: 0.16, length: 0.32, gain: 0.12, type: "triangle" });
      break;
    case "bank":
      // Coins into the jar.
      [1318.5, 1567.98, 1975.53, 2637.02].forEach((freq, index) => tone(ctx, { freq, at: index * 0.07, length: 0.14, gain: 0.07, type: "square" }));
      break;
    case "steal":
      tone(ctx, { freq: 330, at: 0, length: 0.14, gain: 0.12, type: "sawtooth" });
      tone(ctx, { freq: 440, at: 0.12, length: 0.14, gain: 0.12, type: "sawtooth" });
      tone(ctx, { freq: 587.33, at: 0.24, length: 0.3, gain: 0.12, type: "triangle", slideTo: 880 });
      break;
    case "miss":
      tone(ctx, { freq: 220, at: 0, length: 0.42, gain: 0.16, type: "sawtooth", slideTo: 130 });
      break;
    case "category":
      tone(ctx, { freq: 392, at: 0, length: 0.5, gain: 0.07, type: "sine", slideTo: 784 });
      tone(ctx, { freq: 1046.5, at: 0.36, length: 0.4, gain: 0.06, type: "triangle" });
      break;
    case "podium":
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) =>
        tone(ctx, { freq, at: index * 0.13, length: index === 3 ? 0.7 : 0.2, gain: 0.12, type: "triangle" }),
      );
      break;
  }
};
