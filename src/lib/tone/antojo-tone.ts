import type { AntojoId } from "@/lib/para-ti/antojos";
import type { ToneAxis } from "@/lib/tone/rules";

/**
 * Which mood each antojo deals by (FIL-I62-1). «Algo reciente», «Corta» and «Joya escondida» are
 * about when, how long and how hidden, not a feeling: they keep their genre pools as they are.
 */
export const ANTOJO_TONE: Partial<Record<AntojoId, ToneAxis>> = {
  reir: "laugh",
  llorar: "cry",
  miedo: "fear",
  adrenalina: "adrenaline",
  pensar: "think",
};

/** A title belongs in a toned antojo only at or above this score. */
export const TONE_BAR: Record<ToneAxis, number> = {
  laugh: 50,
  cry: 45,
  fear: 50,
  adrenaline: 45,
  think: 45,
};
