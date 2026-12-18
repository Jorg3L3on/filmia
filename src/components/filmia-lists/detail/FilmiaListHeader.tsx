import { cn } from "@/lib/cn";
import { attributionLabel, initials, seenLabel } from "@/lib/filmia-lists/core";
import type { FilmiaListView } from "@/lib/filmia-lists/read";
import { focusRing } from "@/lib/ui";

/**
 * FIL-I82-2 · the top of a Filmia list: who said it (initials, never a photo), the source with its
 * link, or «Selección de Filmia», and «Has visto N de M».
 */
export const FilmiaListHeader = ({ list }: { list: FilmiaListView }) => {
  const said = list.source === "DIJO" && list.saidBy;
  return (
    <header data-part="filmia-list-header" className="space-y-4">
      <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">Lista de Filmia</p>
      <h1 className="font-serif text-3xl leading-tight text-paper sm:text-4xl">{list.name}</h1>
      {list.description ? <p className="max-w-2xl text-fog">{list.description}</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full font-semibold",
              said ? "bg-white/10 text-paper" : "bg-accent text-ink",
            )}
          >
            {said ? initials(list.saidBy!) : "F"}
          </span>
          <span className="min-w-0">
            <span className="block text-paper">{attributionLabel(list)}</span>
            {said && list.sourceName && list.sourceUrl ? (
              <a
                href={list.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn("text-sm text-fog underline underline-offset-2 hover:text-paper", focusRing)}
              >
                Fuente: {list.sourceName}
              </a>
            ) : null}
          </span>
        </span>
        <span className="rounded-full border border-white/10 px-3 py-1 text-sm tabular-nums text-paper" data-part="filmia-list-seen">
          {seenLabel(list.seenCount, list.items.length)}
        </span>
      </div>
    </header>
  );
};
