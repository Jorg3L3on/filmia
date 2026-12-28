import { sectionTitleClass } from "@/components/ficha/section-title";
import { StarScore } from "@/components/ficha/StarScore";
import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { personFirstName } from "@/lib/person-avatar";
import type { TuyoRow } from "@/lib/ficha/los-tuyos";

/**
 * «Los tuyos» (FIL-I95-4): quién de tus listas compartidas también vio la película y cuánto le puso.
 * Sin nadie, la sección no aparece; nunca muestra la reseña de otra persona.
 */
export const LosTuyos = async ({ rowsPromise }: { rowsPromise: Promise<TuyoRow[]> }) => {
  const rows = await rowsPromise;
  if (rows.length === 0) {
    return null;
  }
  return (
    <section id="los-tuyos" aria-labelledby="los-tuyos-h" className="space-y-3" data-ficha-los-tuyos>
      <h2 id="los-tuyos-h" className={sectionTitleClass}>
        Los tuyos
      </h2>
      <ul className="ficha-panel grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map((row) => (
          <li
            key={row.userId}
            className="flex min-h-11 items-center gap-3"
          >
            <PersonAvatar person={{ id: row.userId, name: row.name }} size={36} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-paper">
              {personFirstName(row.name)}
            </span>
            {row.rating == null ? (
              <span className="text-sm text-fog">La vio</span>
            ) : (
              <span className="text-paper" data-testid="tuyo-rating">
                <StarScore rating={row.rating} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
