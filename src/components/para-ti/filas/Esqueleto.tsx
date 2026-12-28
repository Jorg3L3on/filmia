/** Rows still to come, drawn as empty covers of the same size. */
export const FilasEsqueleto = ({ grande = false, rows = 3 }: { grande?: boolean; rows?: number }) => (
  <div role="status" aria-label="Cargando tus filas">
    {Array.from({ length: rows }, (_, row) => (
      <div key={row} className={`fl-fila${grande && row === 0 ? " is-grande" : ""}`} aria-hidden="true" data-skeleton="fila">
        <div className="fl-cabeza">
          <span className="fl-hueco h-7 w-48" />
        </div>
        <div className="fl-riel">
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index} className="fl-hueco fl-portada" />
          ))}
        </div>
      </div>
    ))}
  </div>
);
