/** What the next hit is worth on the ladder (+1, +2, +3…) and what is at risk (step 2). Skeleton: not used yet. */
export const valorSiguiente = (escalon: number): number => escalon + 1;

/** What the two buttons of a turn say: how much you win and how much you risk (step 2). */
export const textoBotones = (_escalon: number, _bote: number): { gana: string; arriesga: string } => ({ gana: "", arriesga: "" });
