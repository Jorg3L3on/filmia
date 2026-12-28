/** The shape every shared page has: the mark, a poster, the name and two lines. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))]" aria-busy="true" aria-label="Cargando">
      <div className="shimmer h-8 w-24 rounded-full" />
      <div className="shimmer aspect-[2/3] w-[52vw] max-w-[220px] rounded-poster" />
      <div className="shimmer h-4 w-28 rounded-full" />
      <div className="shimmer h-10 w-56 rounded-2xl" />
      <div className="shimmer h-16 w-full max-w-prose rounded-2xl" />
    </div>
  );
}
