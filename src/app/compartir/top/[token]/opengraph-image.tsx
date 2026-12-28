import { loadOgMark, OgFrame } from "@/components/share/og";
import { jpegCard, OG_SIZE } from "@/components/share/og-jpeg";
import { getSharedTop } from "@/lib/share-top-store";
import { topOg } from "./top-card";

export const alt = "El top del año en Filmia";
export const size = OG_SIZE;
export const contentType = "image/jpeg";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const top = await getSharedTop((await params).token);
  return top ? topOg(top) : jpegCard(<OgFrame mark={await loadOgMark()}>{null}</OgFrame>);
}
