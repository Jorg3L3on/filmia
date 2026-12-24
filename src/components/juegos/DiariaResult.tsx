import type { ReactNode } from "react";
import { Encabezado, Juego } from "@/components/juegos/piezas/Encabezado";
import { Resultado } from "@/components/juegos/Resultado";
import { diariaNumber, DIARIAS, type DiariaId } from "@/lib/juegos/diarias/core";
import type { DiariaTable } from "@/lib/juegos/diarias/store";
import type { DayTableRow } from "@/lib/juegos/partidas";

/** A daily's result (FIL-I54) in the shape every daily shares (`Resultado`). */
export const DiariaResult = ({
  id,
  day,
  table,
  ...rest
}: {
  id: DiariaId;
  day: string;
  score: number;
  total: number;
  marks: readonly boolean[];
  fondo: string | null;
  /** «Compartir» and «Ver…». */
  acciones: ReactNode;
  table: DiariaTable;
  rowScore?: (row: DayTableRow) => ReactNode;
  rowExtra?: (row: DayTableRow) => ReactNode;
  children?: ReactNode;
}) => (
  <Resultado nombre={DIARIAS[id].name} detalle={`n.º ${diariaNumber(id, day)}`} streak={table.streak} tabla={table.table} notYet={table.notYet} data-diaria="resultado" {...rest} />
);

/** The screen when today's round could not be made or opened. */
export const DiariaUnavailable = ({ id, failed }: { id: DiariaId; failed: boolean }) => (
  <Juego data-diaria="sin-diaria">
    <Encabezado titulo={DIARIAS[id].name} />
    <main className="jg-sin">
      <p>
        {failed
          ? "No pudimos abrir la diaria ahora. Vuelve a intentarlo en un momento."
          : "Hoy no hay suficientes películas conocidas para armar esta diaria. Mañana lo intentamos otra vez."}
      </p>
    </main>
  </Juego>
);
