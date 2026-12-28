import Link from "next/link";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { requireAdmin } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { adminBallotLine } from "@/lib/quinielas/admin";
import { listCeremonies } from "@/lib/quinielas/ceremonies";
import { ceremonyInfo } from "@/lib/quinielas/hub-core";
import { getClosingTimes, getWinnerCounts } from "@/lib/quinielas/store";
import { dayLabel } from "@/lib/quinielas/view";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const generateMetadata = async () => {
  await requireAdmin();
  return { title: "Admin · Quinielas", robots: { index: false, follow: false } };
};

/** /admin/quinielas (FIL-I51-8): every ceremony with a file, to open its ballots or enter winners. */
export default async function AdminQuinielasPage() {
  await requireAdmin();
  const [closing, winners] = await Promise.all([getClosingTimes(), getWinnerCounts()]);
  const ceremonies = listCeremonies();
  const now = new Date();
  return (
    <AdminFrame
      data-admin-quinielas
      back={{ href: "/admin", label: "Volver a Admin" }}
      title="Quinielas de premios"
      sub={
        <>
          Una entrega nueva se agrega con <code>npm run quiniela:nueva</code> (u <code>oscars:build</code> para el Óscar) y su
          import en <code className="break-all">src/lib/quinielas/ceremonies.ts</code>.
        </>
      }
    >
      <ul className="flex flex-col gap-2.5">
        {ceremonies.map((file) => (
          <li key={file.id}>
            <Link href={`/admin/quinielas/${file.id}`} data-admin-ceremony={file.id} className={cn("vidrio adm-fila", focusRing)}>
              <span>{ceremonyInfo(file).title}</span>
              <span>{adminBallotLine(closing[file.id] ?? null, now)}</span>
              <span>
                Ceremonia: {dayLabel(file.ceremonyOn)} de {file.ceremonyOn.slice(0, 4)} · {winners[file.id] ?? 0} de {file.categories.length}{" "}
                ganadoras
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </AdminFrame>
  );
}
