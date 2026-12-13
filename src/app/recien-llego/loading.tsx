/** «Recién llegó» while the page loads: the real heading, so it does not move when it lands. */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6" aria-busy="true" aria-label="Cargando Recién llegó">
      <header className="act-two-head">
        <p className="font-serif text-3xl" aria-hidden="true">
          Recién <em>llegó</em>
        </p>
      </header>
    </div>
  );
}
