/** While the partida loads: the screen's shape (header, tries row, six faces, search), no names (FIL-I57-3). */
export default function RepartoLoading() {
  return (
    <div className="tanda-screen mx-auto flex w-full max-w-md flex-1 flex-col gap-3" aria-busy="true" aria-label="Cargando Reparto misterioso">
      <div className="flex items-center gap-3">
        <span className="size-11 shrink-0 rounded-full bg-chrome" />
        <span className="h-11 flex-1 rounded-xl bg-chrome/70" />
      </div>
      <span className="h-6 rounded-lg bg-chrome/30" />
      <span className="h-[2.8125rem] w-11/12 rounded bg-chrome/20" />
      <div className="grid grid-cols-3 gap-x-2 gap-y-4 pt-1">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <span key={index} className="flex flex-col items-center gap-1.5">
            <span className="size-[76px] rounded-full bg-chrome/40 motion-safe:animate-pulse" />
            <span className="h-4 w-3/4 rounded bg-chrome/30" />
            <span className="h-3 w-1/2 rounded bg-chrome/20" />
          </span>
        ))}
      </div>
      <span className="h-[3.375rem] rounded-[1.125rem] bg-chrome/40" />
    </div>
  );
}
