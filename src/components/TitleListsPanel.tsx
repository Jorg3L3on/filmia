"use client";

import Link from "next/link";
import { useState } from "react";
import { toggleTitleInList } from "@/app/actions/lists";
import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";
import { isFixedListSlug, isSeriesStatusListSlug, listHref } from "@/lib/list-slugs";
import { sameIdList, useStickyOptimistic } from "@/lib/use-optimistic-action";
import { showToast } from "@/lib/toast";
import { TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { eyebrowClass, focusRing, wellClass } from "@/lib/ui";

export type AssignableList = {
  id: string;
  name: string;
  slug: string | null;
};

type TitleListsPanelProps = {
  titleId: string;
  lists: AssignableList[];
  memberListIds: string[];
  posterPath?: string | null;
};

export const TitleListsPanel = ({
  titleId,
  lists,
  memberListIds,
  posterPath = null,
}: TitleListsPanelProps) => {
  const poster = toastPoster(posterPath);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { value: optimisticIds, error, run } = useStickyOptimistic(
    memberListIds,
    sameIdList,
  );
  const memberIds = new Set(optimisticIds);
  const { daily, custom } = splitAssignableLists(lists);
  // Las listas por estado de serie se llenan solas: se muestran, no se tocan.
  const byStatus = lists.filter(
    (list) => isSeriesStatusListSlug(list.slug) && memberListIds.includes(list.id),
  );

  const handleToggle = (listId: string) => {
    const next = memberIds.has(listId)
      ? optimisticIds.filter((id) => id !== listId)
      : [...optimisticIds, listId];
    setPendingId(listId);
    const adding = !memberIds.has(listId);
    const list = lists.find((item) => item.id === listId);
    showToast({
      title: adding ? TOAST_COPY.addedList : TOAST_COPY.removedList,
      description: list?.name,
      poster,
    });
    run(next, async () => {
      try {
        await toggleTitleInList(listId, titleId);
      } finally {
        setPendingId(null);
      }
    });
  };

  return (
    <section className={`${wellClass} space-y-4 p-5`}>
      <header className="space-y-1">
        <p className={eyebrowClass}>Listas</p>
        <h2 className="font-serif text-xl text-paper">¿Dónde la guardas?</h2>
        <p className="text-sm text-fog">
          Quiero ver, Favoritas y Por rewatch van con un toque. Las
          personalizadas también.
        </p>
      </header>

      <ListChipGroup
        title="Diarias"
        lists={daily}
        memberIds={memberIds}
        pendingId={pendingId}
        onToggle={handleToggle}
      />

      <StatusListGroup lists={byStatus} />

      {custom.length > 0 ? (
        <ListChipGroup
          title="Personalizadas"
          lists={custom}
          memberIds={memberIds}
          pendingId={pendingId}
          onToggle={handleToggle}
        />
      ) : (
        <p className="text-sm text-mist">
          Aún no hay colecciones propias.{" "}
          <Link
            href="/listas/nueva"
            className={`text-accent underline-offset-2 hover:underline ${focusRing}`}
          >
            Crear una lista
          </Link>
        </p>
      )}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      {custom.length > 0 ? (
        <Button href="/listas/nueva" variant="ghost">
          Nueva lista
        </Button>
      ) : null}
    </section>
  );
};

/**
 * Diarias (Quiero ver, Favoritas, Por rewatch) vs. the user's own collections.
 * Las listas por estado de serie no son seleccionables: las gobierna el estado.
 */
export const splitAssignableLists = <T extends AssignableList>(lists: readonly T[]) => ({
  daily: lists.filter(
    (list) => isFixedListSlug(list.slug) && !isSeriesStatusListSlug(list.slug),
  ),
  custom: lists.filter((list) => !isFixedListSlug(list.slug)),
});

const statusChipClass =
  "inline-flex rounded-full border border-dashed border-chrome px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-fog";

/**
 * «Series en progreso» / «Series abandonadas» en las que ya está el título:
 * solo lectura, porque las gobierna el estado de la serie. `linked` las vuelve
 * enlaces a la lista (off donde la selección aún no se guarda).
 */
export const StatusListGroup = ({
  lists,
  linked = true,
}: {
  lists: AssignableList[];
  linked?: boolean;
}) => {
  if (lists.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-mist">
        Por estado
      </p>
      <ul className="flex flex-wrap gap-2">
        {lists.map((list) => (
          <li key={list.id}>
            {linked ? (
              <Link
                href={listHref(list)}
                className={cn(
                  statusChipClass,
                  "hover:border-line-hover hover:text-paper",
                  focusRing,
                )}
              >
                {list.name}
              </Link>
            ) : (
              <span className={statusChipClass}>{list.name}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-mist">Se actualiza sola con el estado de la serie.</p>
    </div>
  );
};

/** Chip row shared by the ficha panel and Buscar's «Agregar a lista» picker. */
export const ListChipGroup = ({
  title,
  lists,
  memberIds,
  pendingId,
  onToggle,
  showOpenLink = true,
  size = "sm",
}: {
  title: string;
  lists: AssignableList[];
  memberIds: ReadonlySet<string>;
  pendingId: string | null;
  onToggle: (listId: string) => void;
  /** «ver» next to included chips; off where the selection is not saved yet. */
  showOpenLink?: boolean;
  /** md = 36 px chips for a sheet picked with a thumb (Buscar, FIL-I22-5). */
  size?: "sm" | "md";
}) => {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-mist">
        {title}
      </p>
      <ul className="flex flex-wrap gap-2">
        {lists.map((list) => {
          const included = memberIds.has(list.id);
          const href = listHref(list);

          return (
            <li key={list.id} className="flex min-w-0 max-w-full items-center gap-1">
              <button
                type="button"
                onClick={() => onToggle(list.id)}
                disabled={pendingId === list.id}
                aria-pressed={included}
                aria-label={
                  included
                    ? `Quitar de ${list.name}`
                    : `Añadir a ${list.name}`
                }
                className={cn(
                  "press-scale tab-transition inline-flex min-w-0 max-w-full items-center rounded-full border text-left text-[11px] font-medium uppercase tracking-[0.14em] [overflow-wrap:anywhere]",
                  size === "md" ? "min-h-9 px-3.5 py-1.5" : "px-3 py-1.5",
                  focusRing,
                  included
                    ? "border-accent bg-accent text-ink"
                    : "border-chrome text-fog hover:border-line-hover hover:text-paper",
                )}
              >
                {list.name}
              </button>
              {included && showOpenLink ? (
                <Link
                  href={href}
                  className={`rounded-full px-1 text-[10px] text-mist hover:text-paper ${focusRing}`}
                  aria-label={`Abrir ${list.name}`}
                >
                  ver
                </Link>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
