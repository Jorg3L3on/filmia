import { OG_COLORS } from "@/components/share/og";

/** From here the list goes in two columns: a 9:16 story fits about 24 rows in one (the Globos have 28). */
const DOS_COLUMNAS = 20;

export type ImagenFila = {
  id: string;
  label: string;
  value: string;
  /** Nothing chosen or announced yet. */
  dim: boolean;
  /** The dot before the row, in the night's image. */
  dot?: string;
};

const recorta = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const Punto = ({ color }: { color: string }) => (
  <div style={{ display: "flex", flexShrink: 0, width: 22, height: 22, borderRadius: 11, marginRight: 18, backgroundColor: color }} />
);

/** The categories of a quiniela's image to share, sized so that every one fits (FIL-137). Satori: inline styles only. */
export const ImagenFilas = ({ rows }: { rows: ImagenFila[] }) => {
  const line = "1px solid rgba(240,242,244,0.12)";
  const color = (row: ImagenFila) => (row.dim ? OG_COLORS.fog : OG_COLORS.paper);
  if (rows.length <= DOS_COLUMNAS) {
    return (
      <div style={{ display: "flex", flexDirection: "column", marginTop: 36, flex: 1 }}>
        {rows.map((row) => (
          <div key={row.id} style={{ display: "flex", alignItems: "center", borderTop: line, padding: "9px 0", fontSize: 31 }}>
            {row.dot ? <Punto color={row.dot} /> : null}
            <div style={{ display: "flex", width: 320, color: OG_COLORS.fog, fontSize: 27 }}>{row.label}</div>
            <div style={{ display: "flex", flex: 1, color: color(row), fontWeight: 600 }}>{recorta(row.value, 34)}</div>
          </div>
        ))}
      </div>
    );
  }
  const half = Math.ceil(rows.length / 2);
  return (
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 36, flex: 1 }}>
      {[rows.slice(0, half), rows.slice(half)].map((column, index) => (
        <div key={index} style={{ display: "flex", flexDirection: "column", width: 440 }}>
          {column.map((row) => (
            <div key={row.id} style={{ display: "flex", alignItems: "center", borderTop: line, height: 1200 / half }}>
              {row.dot ? <Punto color={row.dot} /> : null}
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", color: OG_COLORS.fog, fontSize: 24 }}>{row.label}</div>
                <div style={{ display: "flex", color: color(row), fontSize: 29, fontWeight: 600 }}>{recorta(row.value, row.dot ? 25 : 28)}</div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
