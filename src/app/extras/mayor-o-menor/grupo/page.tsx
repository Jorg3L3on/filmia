import { NavLabel } from "@/components/NavOriginTracker";
import { GrupoLoader } from "@/components/juegos/grupo/GrupoLoader";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mayor o menor en grupo" } as const;

/**
 * Mayor o menor en grupo (FIL-I70): one screen for the whole group, shared to the TV. The game owns
 * the whole viewport at every size (no dock, no header): see `.grupo-screen`.
 */
export default async function GrupoPage() {
  await requireUserId();
  return (
    <>
      <NavLabel label="Mayor o menor en grupo" />
      <GrupoLoader />
    </>
  );
}
