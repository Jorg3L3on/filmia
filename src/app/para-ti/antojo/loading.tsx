/** «Se me antoja» while it loads: its title and field, and covers to come. */
export default function Loading() {
  return (
    <div className="fl" aria-busy="true" aria-label="Cargando Se me antoja">
      <div className="fl-arriba" aria-hidden="true">
        <span className="fl-hueco size-11 !rounded-full" />
        <span className="fl-hueco size-11 !rounded-full" />
      </div>
      <div className="fl-lado pt-6">
        <h1 className="fl-h1 is-antojo">¿Qué se te antoja?</h1>
        <span className="fl-hueco mt-4 h-[3.625rem] !rounded-full" aria-hidden="true" data-skeleton="pedir" />
      </div>
      <div className="fl-pedido" aria-hidden="true">
        <div className="fl-riel">
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index} className="fl-hueco fl-portada" />
          ))}
        </div>
      </div>
    </div>
  );
}
