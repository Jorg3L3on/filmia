"use client";

import Link from "next/link";
import { toggleTitleInList } from "@/app/actions/lists";
import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";
import { isFixedListSlug, isSeriesStatusListSlug, listHref } from "@/lib/list-slugs";
import { sameIdList, useStickyOptimistic } from "@/lib/use-optimistic-action";
import { showToast } from "@/lib/toast";
import { TOAST_COPY, toastPoster } from "@/lib/toast-alerts";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { eyebrowClass, focusRing } from "@/lib/ui";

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
  const { value: optimisticIds, error, isSaving, run } = useStickyOptimistic(
    memberListIds,
    sameIdList,
    `listas:${titleId}`,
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
    const adding = !memberIds.has(listId);
    const list = lists.find((item) => item.id === listId);
    const save = async () => {
      await toggleTitleInList(listId, titleId);
      showToast({
        title: adding ? TOAST_COPY.addedList : TOAST_COPY.removedList,
        description: list?.name,
        poster,
      });
    };
    run(next, save, listId);
  };

  return (
    <section className="ficha-panel space-y-4">
      <header className="space-y-1">
        <p className={eyebrowClass}>Listas</p>
        <h2 className={sectionTitleClass}>¿Dónde la guardas?</h2>
        <p className="text-sm text-fog">
          Quiero ver, Favoritas y Por rewatch van con un toque. Las
          personalizadas también.
        </p>
      </header>

      <ListChipGroup
        title="Diarias"
        lists={daily}
        memberIds={memberIds}
        isPending={isSaving}
        onToggle={handleToggle}
      />

      <StatusListGroup lists={byStatus} />

      {custom.length > 0 ? (
        <ListChipGroup
          title="Personalizadas"
          lists={custom}
          memberIds={memberIds}
          isPending={isSaving}
          onToggle={handleToggle}
        />
      ) : (
        <p className="text-sm text-mist">
          Aún no hay colecciones propias.{" "}
          <Link
            href="/listas/nueva"
            className={`relative inline-flex min-h-11 items-center font-medium text-paper underline underline-offset-4 ${focusRing}`}
          >
            Crear una lista
          </Link>
        </p>
      )}

      {error ? (
        <p role="alert" className="vidrio-aviso">
          {error}
        </p>
      ) : null}

      {custom.length > 0 ? (
        <Button href="/listas/nueva" variant="secondary">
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
  "vidrio vidrio-toque inline-flex min-h-9 items-center px-3.5 text-sm font-medium";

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
      <p className={eyebrowClass}>
        Por estado
      </p>
      <ul className="flex flex-wrap gap-2">
        {lists.map((list) => (
          <li key={list.id}>
            {linked ? (
              <Link
                href={listHref(list)}
                className={cn(statusChipClass, focusRing)}
              >
                {list.name}
              </Link>
            ) : (
              <span className={statusChipClass}>{list.name}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-mist">Se actualiza sola con el estado de la serie.</p>
    </div>
  );
};

/** Chip row shared by the ficha panel and Buscar's «Agregar a lista» picker. */
export const ListChipGroup = ({
  title,
  lists,
  memberIds,
  isPending = () => false,
  onToggle,
  showOpenLink = true,
}: {
  title: string;
  lists: AssignableList[];
  memberIds: ReadonlySet<string>;
  isPending?: (listId: string) => boolean;
  onToggle: (listId: string) => void;
  /** «ver» next to included chips; off where the selection is not saved yet. */
  showOpenLink?: boolean;
  /** No longer used: every chip has 36 px and 44 px for the finger (FIL-145). Kept for Buscar's picker. */
  size?: "sm" | "md";
}) => {
  return (
    <div className="space-y-2">
      <p className={eyebrowClass}>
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
                disabled={isPending(list.id)}
                aria-pressed={included}
                aria-label={
                  included
                    ? `Quitar de ${list.name}`
                    : `Añadir a ${list.name}`
                }
                className={cn(
                  "vidrio vidrio-toque press-scale tab-transition inline-flex min-h-9 min-w-0 max-w-full items-center px-3.5 py-1.5 text-left text-sm font-medium [overflow-wrap:anywhere]",
                  focusRing,
                  included && "vidrio-elegido",
                )}
              >
                {list.name}
              </button>
              {included && showOpenLink ? (
                <Link
                  href={href}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-sm text-paper underline underline-offset-4 ${focusRing}`}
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
