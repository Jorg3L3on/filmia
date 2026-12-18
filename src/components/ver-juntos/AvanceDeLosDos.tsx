import type { RoomProgress } from "@/lib/ver-juntos/core";

/**
 * FIL-IDEA46 · how far each person is while swiping: counts only, never the other one's answers.
 * Skeleton: one line of text; step 4 gives it its design and the notices.
 */
export function AvanceDeLosDos({ progress }: { progress: RoomProgress }) {
  return (
    <p className="text-xs opacity-70" data-sala-avance>
      Tú: {progress.mine} de {progress.total}
      {progress.joined ? ` · La otra persona: ${progress.theirs} de ${progress.total}` : " · La otra persona aún no entra"}
    </p>
  );
}
