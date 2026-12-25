import { getSharedReview } from "@/lib/share";
import { loadOgMark, OgFrame } from "@/components/share/og";
import { jpegCard, OG_SIZE } from "@/components/share/og-jpeg";
import { reviewCard } from "./review-card";

export const alt = "Reseña en Filmia";
export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

/** What a chat or a social network shows for the link. */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const review = await getSharedReview((await params).token);
  return review ? reviewCard(review) : jpegCard(<OgFrame mark={await loadOgMark()}>{null}</OgFrame>);
}
