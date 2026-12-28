"use client";

import { useCallback, useId, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { Sheet, SheetHandle } from "@/components/Sheet";
import { catalogBarButtonClass } from "@/components/catalog-filters/filter-ui";
import { cn } from "@/lib/cn";

type CatalogMoreFiltersProps = {
  open: boolean;
  activeCount?: number;
  onOpen: () => void;
  onClose: () => void;
  onClear: () => void;
  onApply: () => void;
  /** Phone: a round icon button (the label stays for screen readers); desktop keeps the pill. */
  compactOnMobile?: boolean;
  /** Opened from elsewhere (list «···» menu, FIL-I44-2): render only the sheet. */
  hideTrigger?: boolean;
  children: ReactNode;
};

export const CatalogMoreFilters = ({
  open,
  activeCount = 0,
  onOpen,
  onClose,
  onClear,
  onApply,
  compactOnMobile = false,
  hideTrigger = false,
  children,
}: CatalogMoreFiltersProps) => {
  const titleId = useId();

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  return (
    <>
      {hideTrigger ? null : (
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          activeCount > 0 ? `Filtros, ${activeCount} activos` : "Filtros"
        }
        className={cn(
          catalogBarButtonClass,
          compactOnMobile && "max-sm:size-11 max-sm:justify-center max-sm:gap-0 max-sm:px-0",
        )}
      >
        <FunnelIcon />
        <span className={compactOnMobile ? "max-sm:sr-only" : undefined}>Filtros</span>
        {activeCount > 0 ? (
          <span
            className={cn(
              "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-white px-1.5 text-sm font-bold text-[#14181d]",
              compactOnMobile && "max-sm:absolute max-sm:-right-1 max-sm:-top-1 max-sm:px-1",
            )}
          >
            {activeCount}
          </span>
        ) : null}
      </button>
      )}

      <Sheet
        open={open}
        onClose={handleClose}
        labelledBy={titleId}
        overlayLabel="Cerrar filtros"
        layer="top"
        dragDismiss
        portal
        panelClassName="max-h-[min(42rem,90dvh)]"
      >
        <div className="flex flex-col items-center px-5 pt-3">
          <SheetHandle />
          <h2
            id={titleId}
            className="w-full text-left font-serif text-3xl text-paper"
          >
            Filtros
          </h2>
        </div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5" data-no-sheet-drag>
          {children}
        </div>
        <div className="flex gap-3 border-t border-line px-5 py-4">
          <Button type="button" variant="ghost" onClick={onClear} className="flex-1">
            Limpiar
          </Button>
          <Button type="button" onClick={onApply} className="flex-1 gap-2">
            <CheckIcon />
            Aplicar
          </Button>
        </div>
      </Sheet>
    </>
  );
};

export const FunnelIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-4 w-4"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M5 6h14l-5.2 6.4V17l-3.6 2v-6.6Z"
    />
  </svg>
);

const CheckIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-4 w-4"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="m6.5 12 3.5 3.5 7.5-7.5" />
  </svg>
);
