import { getSharedTitle } from "@/lib/share";
import { loadOgMark, OgFrame } from "@/components/share/og";
import { jpegCard, OG_SIZE } from "@/components/share/og-jpeg";
import { titleCard } from "./title-card";

export const alt = "Película o serie en Filmia";
export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

/** What a chat or a social network shows for the link. */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const title = await getSharedTitle((await params).token);
  return title ? titleCard(title) : jpegCard(<OgFrame mark={await loadOgMark()}>{null}</OgFrame>);
}
