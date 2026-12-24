import { Carga } from "@/components/juegos/piezas/Carga";
import { MAYOR_PATH } from "@/lib/juegos/mayor/core";

export default function MayorDiariaLoading() {
  return <Carga titulo="Mayor o menor" forma="duelo" volver={MAYOR_PATH} />;
}
