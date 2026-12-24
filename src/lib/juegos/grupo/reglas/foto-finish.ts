/** A tie closer than this is a photo finish, shown in slow motion (step 4). */
export const UMBRAL_FOTO_FINISH = 0.05;
export const PUNTOS_FOTO_FINISH = 2;

/** Skeleton: no reveal is a photo finish yet. */
export const esFotoFinish = (_mostrado: number, _oculto: number): boolean => false;
