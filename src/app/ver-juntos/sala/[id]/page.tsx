import { notFound } from "next/navigation";
import { resolveRoomVoter } from "@/app/actions/ver-juntos";
import { SalaScreen } from "@/components/ver-juntos/SalaScreen";
import { loadRoomLink } from "@/lib/ver-juntos/rooms-store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu sala · Ver juntos", robots: { index: false, follow: false } } as const;

/** FIL-I83-1 · one address per room; only its two people may open it. */
export default async function SalaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const voter = await resolveRoomVoter(id);
  if (!voter) notFound();
  return <SalaScreen roomId={id} link={voter === "host" ? await loadRoomLink(id) : null} />;
}
