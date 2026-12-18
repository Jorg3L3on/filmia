import { VER_JUNTOS_PATH, type RoomState } from "@/lib/ver-juntos/core";

export type SalaStep = {
  /** Where the room's address sends you straight away; `null` shows the room screen. */
  redirect: string | null;
  /** The room screen's main button: the step that comes next for this person. */
  action: { label: string; href: string };
};

/**
 * FIL-I83-2 · the room's one address always leads to the step it is on. While someone still has
 * cards to swipe (or nobody joined yet) it shows the room with its button; waiting for the other
 * one and the result open their own screens.
 */
export const salaStep = (roomId: string, status: { state: RoomState; mine: number; total: number }): SalaStep => {
  const deslizar = `${VER_JUNTOS_PATH}/deslizar?sala=${roomId}`;
  const espera = `${VER_JUNTOS_PATH}/espera?sala=${roomId}`;
  const resultado = `${VER_JUNTOS_PATH}/resultado?sala=${roomId}`;
  const allSwiped = status.total > 0 && status.mine >= status.total;
  switch (status.state) {
    case "resultado":
      return { redirect: resultado, action: { label: "Ver el resultado", href: resultado } };
    case "esperando-al-otro":
      return { redirect: espera, action: { label: "Ver su avance", href: espera } };
    case "votando":
      return { redirect: null, action: { label: status.mine > 0 ? "Seguir deslizando" : "Entrar a deslizar", href: deslizar } };
    case "esperando-invitado":
      return allSwiped
        ? { redirect: null, action: { label: "Ya deslizaste todo: ver la espera", href: espera } }
        : { redirect: null, action: { label: status.mine > 0 ? "Seguir deslizando" : "Entrar a deslizar", href: deslizar } };
  }
};
