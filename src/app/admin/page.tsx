import { AdminPanel } from "@/components/admin/AdminPanel";
import { requireAdmin } from "@/lib/admin";
import { loadAdminUsers, loadApiUsage } from "@/lib/admin-stats";
import { loadArrivalsReport } from "@/lib/recien-llego/admin-arrivals";
import { portraitStatus } from "@/lib/gusto/jobs-store";
import { aiStatus, readAiLimits } from "@/lib/ai/store";
import { loadExtrasUsage } from "@/lib/juegos/metrics";

export const dynamic = "force-dynamic";

// Behind the same check as the page, so a 404 never carries the «Admin» tab title.
export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin", robots: { index: false, follow: false } };
};

/** FIL-I37 · /admin: only `ADMIN_EMAILS` get here, everyone else a 404. Not in nav. */
export default async function AdminPage() {
  await requireAdmin();
  const now = new Date();
  const [usage, users, ai, gusto, limits, arrivals, extras] = await Promise.all([
    loadApiUsage(now),
    loadAdminUsers(),
    aiStatus().catch(() => null),
    portraitStatus().catch(() => null),
    readAiLimits().catch(() => null),
    loadArrivalsReport(now),
    loadExtrasUsage(now).catch(() => null),
  ]);
  return <AdminPanel usage={usage} users={users} now={now} ai={ai} gusto={gusto} limits={limits} arrivals={arrivals} extras={extras} />;
}
