import { cn } from "@/lib/cn";

/** The result squares of the retos (FIL-I56-1). The games themselves draw hits and misses with `Tira`. */

export type SquareState = "ok" | "no" | "now" | "empty";

const squareState = (answer: boolean | undefined, index: number, current: number | null): SquareState =>
  answer === true ? "ok" : answer === false ? "no" : index === current ? "now" : "empty";

const squareSize = {
  md: "size-[1.375rem] rounded-md",
  sm: "size-[0.8125rem] rounded-[4px]",
  wide: "h-2.5 min-w-0 flex-1 rounded-full",
} as const;

/**
 * One square per answer. A hit is filled; a miss is hollow (a red outline on a dark well), so the
 * two read apart without color. `current` marks the step in play with a paper outline.
 */
export const ResultSquares = ({
  answers,
  total,
  current = null,
  size = "md",
  label,
  className,
}: {
  answers: readonly (boolean | null | undefined)[];
  total?: number;
  current?: number | null;
  size?: keyof typeof squareSize;
  label?: string;
  className?: string;
}) => {
  const count = total ?? answers.length;
  const hits = answers.filter((answer) => answer === true).length;
  return (
    <span
      role="img"
      aria-label={label ?? `${hits} de ${count}`}
      className={cn("flex", size === "wide" ? "w-full gap-1" : size === "sm" ? "flex-wrap gap-[3px]" : "flex-wrap gap-[5px]", className)}
      data-pieza="cuadritos"
    >
      {Array.from({ length: count }, (_, index) => {
        const state = squareState(answers[index] ?? undefined, index, current);
        return (
          <span
            key={index}
            className={cn(
              "juego-square shrink-0",
              squareSize[size],
              state === "ok" && "bg-success",
              state === "no" && "bg-danger-well",
              state === "now" && "bg-transparent",
              state === "empty" && "bg-chrome",
            )}
            style={
              state === "no"
                ? { boxShadow: `inset 0 0 0 ${size === "md" ? 2 : 1.5}px var(--danger)` }
                : state === "now"
                  ? { boxShadow: "inset 0 0 0 2px var(--paper)" }
                  : undefined
            }
            data-square={state}
          />
        );
      })}
    </span>
  );
};

/** Small squares, one per answer: a hit filled, a miss hollow. */
export const Squares = ({ answers, total, small = false }: { answers: readonly boolean[]; total?: number; small?: boolean }) => (
  <ResultSquares answers={answers} total={total} size={small ? "sm" : "md"} />
);
