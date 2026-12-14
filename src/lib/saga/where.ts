/**
 * Where to watch one part of a saga in Mexico (FIL-I77-3): your platform
 * (TUYA), else another included one, else rent, else «No está en México».
 * Parts outside the catalog read their availability cached, without holding
 * the ficha. Skeleton: wired into each poster, always null for now.
 */

export type SagaWhereKind = "mine" | "included" | "rent" | "none";

export type SagaPartWhere = {
  kind: SagaWhereKind;
  /** The words on the chip, e.g. «Disney+» or «No está en México». */
  label: string;
};

export const getSagaPartWhere = async (userId: string, tmdbId: number): Promise<SagaPartWhere | null> => {
  void userId;
  void tmdbId;
  return null;
};
