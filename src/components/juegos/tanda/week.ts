import { daysOfWeek, mondayOf } from "@/lib/juegos/tanda/core";

/** L M M J V S D: the week starts on Monday, as the tanda's week does. */
const LETTERS = ["L", "M", "M", "J", "V", "S", "D"] as const;
const NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"] as const;

export type WeekBoxState = "played" | "missed" | "today" | "later";
export type WeekBox = { day: string; letter: string; name: string; state: WeekBoxState; played: boolean };

/**
 * The Corte's seven boxes (FIL-I80-2): played, not played, today and the days still to come.
 * No streak and no penalty: a missed day is only an empty box.
 */
export const weekBoxes = (today: string, played: readonly string[]): WeekBox[] => {
  const playedSet = new Set(played);
  return daysOfWeek(mondayOf(today)).map((day, index) => ({
    day,
    letter: LETTERS[index]!,
    name: NAMES[index]!,
    played: playedSet.has(day),
    state: day === today ? "today" : day > today ? "later" : playedSet.has(day) ? "played" : "missed",
  }));
};

/** «Jugaste 3 días esta semana»: a count, never a streak. */
export const weekSummary = (boxes: readonly WeekBox[]) => {
  const count = boxes.filter((box) => box.played).length;
  if (count === 0) return "Esta semana aún no juegas";
  return `Jugaste ${count} ${count === 1 ? "día" : "días"} esta semana`;
};
