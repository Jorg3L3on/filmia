/** While the partida loads: the screen's shape (full-width crop, the six-step scale, search), no image (FIL-I57-1). */
export default function DetalleLoading() {
  return (
    <div className="tanda-screen mx-auto flex w-full max-w-md flex-1 flex-col gap-3" aria-busy="true" aria-label="Cargando Detalle">
      <div className="flex items-center gap-3">
        <span className="size-11 shrink-0 rounded-full bg-chrome" />
        <span className="h-11 flex-1 rounded-xl bg-chrome/70" />
      </div>
      <span className="aspect-square w-full rounded-[1.625rem] bg-chrome/60 motion-safe:animate-pulse" />
      <span className="h-[2.625rem] rounded-lg bg-chrome/30" />
      <span className="h-[3.375rem] rounded-[1.125rem] bg-chrome/40" />
    </div>
  );
}
