/** A page of Para ti while it loads: its title and a grid of empty covers. */
export const EsqueletoPagina = ({ heroe = false, label }: { heroe?: boolean; label: string }) => (
  <div className="fl" aria-busy="true" aria-label={label}>
    <div className="fl-arriba" aria-hidden="true">
      <span className="fl-hueco size-11 !rounded-full" />
    </div>
    <div className={heroe ? "fl-heroe fl-lado" : "fl-lado mt-4"} aria-hidden="true">
      <span className="fl-hueco h-9 w-56" />
    </div>
    <div className="fl-cuadricula fl-lado mt-5" aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className="fl-hueco fl-portada" />
      ))}
    </div>
  </div>
);
