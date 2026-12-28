import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";

export const OG_SIZE = { width: 1200, height: 630 };

/** next/og's own header: the link preview is always read again. */
const REVALIDATE = "public, max-age=0, must-revalidate";

/**
 * A card as JPEG: next/og only makes PNG, and a poster in PNG weighs about five times more.
 * 4:4:4 keeps the small coloured text and the stars sharp.
 */
export const jpegCard = async (
  card: ReactElement,
  cacheControl = REVALIDATE,
  { headers, ...options }: Omit<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>, "headers"> & { headers?: Record<string, string> } = OG_SIZE,
) => {
  const png = await new ImageResponse(card, options).arrayBuffer();
  const jpeg = await sharp(Buffer.from(png)).jpeg({ quality: 82, chromaSubsampling: "4:4:4" }).toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": cacheControl, ...headers },
  });
};
