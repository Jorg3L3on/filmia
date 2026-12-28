import { premiereDayLabel } from "@/lib/cine-alerts";

/**
 * «Llega a cines» made visible (FIL-I23-2). The model does not change: a film in Quiero ver
 * gets the push when it premieres, one switch per device in Perfil. These are only the words.
 */

/** What this device can promise when its notices are off (FIL-151). */
export const TURN_ON_ALERTS = "Enciende los avisos";

/** Second line under «Quiero ver» in the anchored menu; only for a film that has not premiered. */
export const watchlistAlertHint = (
  film: { status: string; mxReleaseDate: string },
  today: string,
  pushOnThisDevice: boolean | null,
) => {
  if (film.status !== "upcoming" || pushOnThisDevice === null) {
    return null;
  }
  return pushOnThisDevice ? `Te avisamos ${premiereDayLabel(film.mxReleaseDate, today)}` : TURN_ON_ALERTS;
};

/** The line under an upcoming film that was in Quiero ver when the page opened. */
export const alertLine = ({ saved, watched, push }: { saved: boolean; watched: boolean; push: boolean | null }) => {
  if (watched) {
    return { text: "Vista", bell: false, settings: false };
  }
  if (!saved) {
    return { text: "Ya no está en Quiero ver", bell: false, settings: false };
  }
  return push === false
    ? { text: TURN_ON_ALERTS, bell: true, settings: true }
    : { text: "Te avisamos", bell: true, settings: false };
};

/** The toast after adding an upcoming film to Quiero ver from Cine. */
export const watchlistAlertToast = (
  film: { name: string; status: string; mxReleaseDate: string },
  today: string,
  pushOnThisDevice: boolean,
) => {
  if (film.status !== "upcoming") {
    return null;
  }
  const day = premiereDayLabel(film.mxReleaseDate, today);
  return {
    title: "Añadida a Quiero ver",
    description: pushOnThisDevice
      ? `«${film.name}» se estrena ${day}. Te avisamos ese día.`
      : `«${film.name}» se estrena ${day}. Enciende los avisos en Perfil para enterarte.`,
    needsPush: !pushOnThisDevice,
  };
};
