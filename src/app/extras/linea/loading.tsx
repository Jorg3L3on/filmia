/** While the partida loads: the line's shape and the card at the bottom, no films (FIL-I57-2). */
export default function LineaLoading() {
  return (
    <div className="tanda-screen mx-auto flex w-full max-w-md flex-1 flex-col gap-3" aria-busy="true" aria-label="Cargando Línea de tiempo">
      <div className="flex items-center gap-3">
        <span className="size-11 shrink-0 rounded-full bg-chrome" />
        <span className="h-11 flex-1 rounded-xl bg-chrome/70" />
      </div>
      {[0, 1, 2].map((index) => (
        <span key={index} className="ml-10 h-14 rounded-xl bg-chrome/40" />
      ))}
      <span className="flex-1" />
      <span className="mb-2 h-[6.75rem] rounded-[1.375rem] bg-chrome/60 motion-safe:animate-pulse" />
    </div>
  );
}
