import { DECK_SIZE } from "@/lib/ver-juntos/core";

/** FIL-I83-4 · the notices of the swipe screen: each one says what happened and what to do. */
export type Notice = { kind: "preparando" | "sin-titulos" | "pocos-titulos" | "sin-conexion" | "no-guardado"; title: string; body: string };

/** How long an empty deck counts as «being prepared» before it means there were not enough titles. */
export const PREPARING_MS = 60_000;
/** Below this many cards the deck is short and the screen says so. */
export const MIN_CARDS = 8;

export const deckNotice = ({ cards, createdAt, now }: { cards: number; createdAt: Date; now: Date }): Notice | null => {
  if (cards === 0 && now.getTime() - createdAt.getTime() < PREPARING_MS) {
    return {
      kind: "preparando",
      title: `Preparando ${DECK_SIZE} tarjetas…`,
      body: "Estamos juntando títulos para los dos. Esta pantalla se actualiza sola en unos segundos.",
    };
  }
  if (cards === 0) {
    return {
      kind: "sin-titulos",
      title: "No hay títulos suficientes",
      body: "Agrega títulos a Quiero ver o elige tus plataformas en Perfil, y luego crea una sala nueva.",
    };
  }
  if (cards < MIN_CARDS) {
    return {
      kind: "pocos-titulos",
      title: `Solo hay ${cards} tarjetas`,
      body: "Pueden deslizarlas ya. Para la próxima, agrega más títulos a Quiero ver.",
    };
  }
  return null;
};

export const voteFailureNotice = ({ online, threw }: { online: boolean; threw: boolean }): Notice =>
  !online || threw
    ? {
        kind: "sin-conexion",
        title: "Sin conexión",
        body: "Tu voto no se guardó. Revisa tu conexión y vuelve a tocar Sí o No; tus votos anteriores están guardados.",
      }
    : {
        kind: "no-guardado",
        title: "No se pudo guardar",
        body: "Intenta de nuevo. Si sigue fallando, abre otra vez el enlace de la sala.",
      };
