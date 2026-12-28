import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { QuinielaCloseForm, QuinielaWinnerForm } from "@/components/admin/QuinielaAdminForms";
import { requireAdmin } from "@/lib/admin";
import { adminBallotLine, utcToMexicoCityLocal } from "@/lib/quinielas/admin";
import { loadCategories } from "@/lib/quinielas/ballot-load";
import { getCeremony } from "@/lib/quinielas/ceremonies";
import { ceremonyInfo } from "@/lib/quinielas/hub-core";
import { getClosesAt, getWinners } from "@/lib/quinielas/store";
import { dayLabel } from "@/lib/quinielas/view";

export const dynamic = "force-dynamic";

export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin · Quinielas", robots: { index: false, follow: false } };
};

const timeFormat = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" });

/**
 * /admin/quinielas/[ceremonia] (FIL-I51-4): open the ballots (closing time) and, the night of the
 * ceremony, enter each winner as it is announced; correct it if needed. A past ceremony nobody
 * plays works as a rehearsal.
 */
export default async function AdminCeremonyPage({ params }: { params: Promise<{ ceremonia: string }> }) {
  await requireAdmin();
  const file = getCeremony((await params).ceremonia);
  if (!file) {
    notFound();
  }
  const ceremony = ceremonyInfo(file);
  const [categories, winners, closesAt] = await Promise.all([
    loadCategories(file.id),
    getWinners(file.id),
    getClosesAt(file.id),
  ]);
  const announced = Object.keys(winners).length;

  return (
    <AdminFrame
      data-admin-quiniela
      back={{ href: "/admin/quinielas", label: "Volver a las quinielas" }}
      title={ceremony.title}
      sub={`${announced} de ${categories?.length ?? 0} anunciadas. La ceremonia es el ${dayLabel(file.ceremonyOn)} de ${file.ceremonyOn.slice(0, 4)}.`}
    >
      <section aria-labelledby="cierre" className="adm-parte">
        <h2 id="cierre">Cierre de boletas</h2>
        <p className="adm-nota">{adminBallotLine(closesAt, new Date())}</p>
        <QuinielaCloseForm ceremonyId={file.id} value={closesAt ? utcToMexicoCityLocal(closesAt) : ""} />
      </section>

      <section aria-labelledby="ganadoras" className="adm-parte">
        <h2 id="ganadoras">Ganadoras</h2>
        {(categories ?? []).map((category) => {
          const winner = winners[category.id];
          const nominee = winner ? category.nominees.find((option) => option.id === winner.nomineeId) : null;
          return (
            <QuinielaWinnerForm
              key={category.id}
              ceremonyId={file.id}
              categoryId={category.id}
              label={category.label}
              nominees={category.nominees.map(({ id, name, detail }) => ({ id, name, detail }))}
              winnerId={winner?.nomineeId ?? null}
              winnerLine={winner ? `Ganó ${nominee?.name ?? winner.nomineeId} · ${timeFormat.format(winner.announcedAt)}` : null}
            />
          );
        })}
      </section>
    </AdminFrame>
  );
}
