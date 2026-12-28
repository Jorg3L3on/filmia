/** Small things a game keeps on this phone. Private windows may refuse: then it simply forgets. */
const PREFIJO = "filmia:juegos:";

export const recuerdo = (clave: string): string | null => {
  try {
    return window.localStorage.getItem(PREFIJO + clave);
  } catch {
    return null;
  }
};

/** Keeps `valor`; null forgets it. */
export const recuerda = (clave: string, valor: string | null) => {
  try {
    if (valor == null) window.localStorage.removeItem(PREFIJO + clave);
    else window.localStorage.setItem(PREFIJO + clave, valor);
  } catch {
    // Nothing depends on it.
  }
};
