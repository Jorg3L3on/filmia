/**
 * Para ti while the page loads (FIL-128): the same rows as the page, as blocks (the switches, the
 * deck's three cards, the card's words and the field to ask), so nothing moves when it lands.
 */
export default function Loading() {
  return (
    <div className="pt" aria-busy="true" aria-label="Cargando Para ti">
      <div className="pt-barra" aria-hidden="true">
        <div className="pt-top avatar-room">
          <span className="size-11 shrink-0 animate-pulse rounded-full bg-white/[0.06]" />
          <span className="h-11 w-24 animate-pulse rounded-full bg-white/[0.06]" />
        </div>
        <div className="pt-filtros">
          <span className="h-11 w-40 animate-pulse rounded-full bg-white/[0.06]" />
          <span className="h-11 w-44 animate-pulse rounded-full bg-white/[0.06]" />
        </div>
      </div>
      <div className="pt-mazo" aria-hidden="true">
        <div className="inicio-deck is-rail" data-skeleton="mazo">
          <div className="inicio-deck-card is-left is-ghost" />
          <div className="inicio-deck-card is-right is-ghost" />
          <div className="inicio-deck-card is-center is-ghost" />
        </div>
      </div>
      <div className="pt-bajo" aria-hidden="true">
        <div className="pt-carta is-vacia" />
        <span className="h-[3.25rem] animate-pulse rounded-full bg-white/[0.06]" data-skeleton="pedir" />
      </div>
    </div>
  );
}
