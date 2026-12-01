import { AdminPanel } from "@/components/admin/AdminPanel";
import { requireAdmin } from "@/lib/admin";
import { loadAdminUsers, loadApiUsage } from "@/lib/admin-stats";
import { portraitStatus } from "@/lib/gusto/jobs-store";
import { aiStatus, readAiLimits } from "@/lib/ai/store";
import { readLabReport } from "@/lib/lab/run";
import { adnStatus } from "@/lib/adn/store";
import { readPideAudience } from "@/lib/pide/store";

export const dynamic = "force-dynamic";
/** The «Laboratorio» run (FIL-I65-1) stops taking accounts at 45 s. */
export const maxDuration = 60;

// Behind the same check as the page, so a 404 never carries the «Admin» tab title.
export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin", robots: { index: false, follow: false } };
};

/** FIL-I37 · /admin: only `ADMIN_EMAILS` get here, everyone else a 404. Not in nav. */
export default async function AdminPage() {
  await requireAdmin();
  const now = new Date();
  const [usage, users, ai, gusto, limits, lab, adn, pide] = await Promise.all([
    loadApiUsage(now),
    loadAdminUsers(),
    aiStatus().catch(() => null),
    portraitStatus().catch(() => null),
    readAiLimits().catch(() => null),
    readLabReport().catch(() => null),
    adnStatus().catch(() => null),
    readPideAudience().catch(() => null),
  ]);
  return <AdminPanel usage={usage} users={users} now={now} ai={ai} gusto={gusto} limits={limits} lab={lab} adn={adn} pide={pide} />;
}
