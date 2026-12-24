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
    <section id="los-tuyos" aria-labelledby="los-tuyos-h" className="space-y-2" data-ficha-los-tuyos>
      <h2 id="los-tuyos-h" className="font-serif text-lg text-paper">
        Los tuyos
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <li
            key={row.userId}
            className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5"
          >
            <PersonAvatar person={{ id: row.userId, name: row.name }} size={36} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-paper">
              {personFirstName(row.name)}
            </span>
            {row.rating == null ? (
              <span className="text-xs text-fog">La vio</span>
            ) : (
              <span
                className="font-serif text-xl text-paper"
                aria-label={`${row.rating} de 10`}
                data-testid="tuyo-rating"
              >
                {row.rating}
                <span className="text-xs text-fog">/10</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
