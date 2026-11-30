import { hash32 } from "@/lib/lab/holdout";
import { TRAITS, type TraitKey } from "@/lib/adn/traits";
import type { BatchAnswer, BatchRequest, GateState } from "@/lib/gusto/batch-job";
import type { AiClient } from "@/lib/gusto/jobs-store";
import type { DnaParams } from "@/lib/adn/reader";

/**
 * FIL-I65-2 · a stand-in for Claude for local runs and tests: it reads the same request the real
 * reader sends (catalog facts only) and answers from the genre and keyword lines with fixed
 * rules plus a little deterministic noise. It is not a reader of taste: it exists so the lab and
 * the engine run on the local Postgres with readings that follow the titles' genres. Never used
 * in production (the cron passes the real client).
 */

type Boost = Partial<Record<TraitKey | "age", number>>;

/** Spanish TMDB genre names → how a title of that genre tends to score. */
const GENRE: Record<string, Boost> = {
  Comedia: { risa: 75, ingenio: 45, absurdo: 35, grueso: 30, ritmo: 60 },
  Animación: { ninos: 70, tierno: 55, espectaculo: 45, risa: 40, age: -8 },
  Familia: { ninos: 80, tierno: 60, violencia: -30, age: -10 },
  Drama: { drama: 80, pensar: 55, ritmo: -20, autor: 35 },
  Romance: { romance: 85, tierno: 45 },
  Terror: { miedo: 85, oscuro: 70, tension: 70, violencia: 50, age: 6 },
  Suspense: { tension: 80, oscuro: 45, ritmo: 30 },
  Acción: { espectaculo: 75, ritmo: 85, violencia: 65, tension: 50 },
  Crimen: { oscuro: 55, violencia: 55, tension: 55, negro: 35, age: 4 },
  "Ciencia ficción": { espectaculo: 65, pensar: 55, raro: 45 },
  Aventura: { espectaculo: 60, ritmo: 60, tierno: 25 },
  Fantasía: { raro: 50, espectaculo: 55, tierno: 30 },
  Misterio: { tension: 60, pensar: 50, ingenio: 35 },
  Bélica: { violencia: 70, drama: 60, oscuro: 60, filo: 35, age: 6 },
  Historia: { drama: 60, pensar: 55, autor: 30 },
  Documental: { pensar: 75, autor: 40, ritmo: -20 },
  Música: { tierno: 40, drama: 40 },
  Western: { violencia: 50, autor: 35, ritmo: 20 },
};

/** English TMDB keywords (as stored) that push one trait. */
const KEYWORD: Array<[RegExp, Boost]> = [
  [/satire|political|parody/i, { filo: 45, ingenio: 25 }],
  [/dark comedy|black comedy|death/i, { negro: 50, oscuro: 25 }],
  [/absurd|surreal|slapstick|spoof/i, { absurdo: 45, raro: 25 }],
  [/awkward|cringe|mockumentary/i, { incomodo: 50 }],
  [/raunchy|sex comedy|gross|stoner/i, { grueso: 50, age: 4 }],
  [/independent film|art house|auteur/i, { autor: 40, raro: 20 }],
  [/friendship|family|heartwarming/i, { tierno: 30 }],
  [/serial killer|gore|slasher/i, { violencia: 40, miedo: 30, oscuro: 30 }],
];

const lineOf = (content: string, label: string) =>
  content
    .split("\n")
    .find((line) => line.startsWith(`${label}: `))
    ?.slice(label.length + 2)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean) ?? [];

/** The fake answer to one request, as JSON text (the shape Claude's structured output has). */
export const fakeDnaAnswer = (content: string) => {
  const genres = lineOf(content, "Genres");
  const keywords = lineOf(content, "Keywords").join(", ");
  const base: Record<string, number> = Object.fromEntries(TRAITS.map((trait) => [trait.key, 12]));
  base.age = 10;
  const apply = (boost: Boost, weight: number) => {
    for (const [key, value] of Object.entries(boost)) {
      if (key === "age" || value! < 0) base[key] = base[key]! + value!;
      else base[key] = Math.max(base[key]!, value! * weight);
    }
  };
  genres.forEach((genre, index) => GENRE[genre] && apply(GENRE[genre]!, index === 0 ? 1 : 0.8));
  for (const [pattern, boost] of KEYWORD) if (pattern.test(keywords)) apply(boost, 1);
  const noise = (key: string) => (hash32(`${content}:${key}`) % 21) - 10;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.round(value)));
  const answer: Record<string, number> = {};
  for (const trait of TRAITS) answer[trait.key] = clamp(base[trait.key]! + noise(trait.key), 100);
  answer.age = clamp(base.age!, 18);
  answer.conf = clamp(40 + genres.length * 10 + (keywords ? 15 : 0), 100);
  return JSON.stringify(answer);
};

/**
 * An AiClient whose batches end at once and answer with `fakeDnaAnswer`. `gate` lets tests turn
 * the switch off; `submitted` records every request it was sent.
 */
export const fakeAiClient = (gate: GateState = { state: "on" }) => {
  const batches = new Map<string, BatchAnswer[]>();
  const submitted: BatchRequest[] = [];
  const client: AiClient = {
    gate: async () => gate,
    pauseAi: async () => {},
    classify: () => null,
    batchStatus: async () => "ended",
    batchResults: async (batchId) => batches.get(batchId) ?? [],
    submit: async (requests) => {
      submitted.push(...requests);
      const id = `fake-${batches.size + 1}`;
      batches.set(
        id,
        requests.map((request) => {
          const params = request.params as DnaParams;
          const content = params.messages[0]?.content ?? "";
          return { customId: request.custom_id, text: fakeDnaAnswer(content) };
        }),
      );
      return id;
    },
  };
  return { client, submitted };
};
