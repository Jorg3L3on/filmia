import { hashSeed } from "@/lib/juegos/seed";

/** A stable monster per person where nobody picked one (tables, retos): the same id always gets the same. */
export const critterDe = (id: string) => Math.abs(hashSeed(id)) % 30;
