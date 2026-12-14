import { getSagaPartWhere } from "@/lib/saga/where";

/**
 * Where to watch one part in Mexico (FIL-I77-3): a written chip on its poster
 * (TUYA, another included platform, rent, or «No está en México»). Streamed
 * per part. Skeleton: wired, draws nothing yet.
 */
export default async function SagaWhere({ userId, tmdbId }: { userId: string; tmdbId: number }) {
  const where = await getSagaPartWhere(userId, tmdbId).catch(() => null);
  if (!where) {
    return null;
  }
  return null;
}
