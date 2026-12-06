/** While the grid loads (the first open of the day reads three filmographies): its shape, no names (FIL-I57-4). */
export default function CuadriculaLoading() {
  return (
    <div className="tanda-screen mx-auto flex w-full max-w-md flex-1 flex-col gap-3" aria-busy="true" aria-label="Cargando La cuadrícula">
      <div className="flex items-center gap-3">
        <span className="size-11 shrink-0 rounded-full bg-chrome" />
        <span className="h-11 flex-1 rounded-xl bg-chrome/70" />
      </div>
      <div className="grid grid-cols-[4.375rem_repeat(3,minmax(0,1fr))] gap-2">
        {Array.from({ length: 16 }, (_, index) =>
          index < 4 ? (
            <span key={index} className="min-h-10" />
          ) : index % 4 === 0 ? (
            <span key={index} className="flex flex-col items-center justify-center gap-1">
              <span className="size-10 rounded-full bg-chrome/50" />
              <span className="h-3 w-12 rounded bg-chrome/30" />
            </span>
          ) : (
            <span key={index} className="aspect-[2/3] rounded-[0.875rem] bg-chrome/50 motion-safe:animate-pulse" />
          ),
        )}
      </div>
      <span className="h-12 rounded-[1.375rem] bg-chrome/30" />
      <span className="h-[4.75rem] rounded-[1.375rem] bg-chrome/30" />
    </div>
  );
}
