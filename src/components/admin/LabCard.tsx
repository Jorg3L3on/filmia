"use client";

import { useActionState } from "react";
import { runLabAction, type LabActionResult } from "@/app/actions/lab-admin";
import type { LabReport } from "@/lib/lab/report";
import { cn } from "@/lib/cn";
import { relativeTimeEs } from "@/lib/relative-time";
import { buttonClass } from "@/lib/ui";

const numberFormat = new Intl.NumberFormat("en-US");
const th = "border-b border-line py-2 font-medium";
const td = "border-b border-surface py-2.5";

/**
 * FIL-I65-1 · «Laboratorio»: how many of each tested account's own saved titles every ranking
 * would have put on the first screen (top 24) and in the top 3, hidden one fold at a time.
 * Counts only: no title, name or email ever reaches this card.
 */
export function LabCard({ report, now }: { report: LabReport | null; now: Date }) {
  const [state, action, pending] = useActionState<LabActionResult | null, FormData>(runLabAction, null);
  const shown = state?.ok ? state.report : report;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-well p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-semibold text-paper">Prueba de recuperación</span>
          <p className="text-sm text-fog">
            Esconde los títulos guardados de cada cuenta, cinco grupos a la vez, y cuenta cuántos encuentra cada orden.
          </p>
        </div>
        <form action={action}>
          <button type="submit" disabled={pending} className={buttonClass({ variant: "primary", size: "sm", pending })}>
            {pending ? "Corriendo…" : "Correr"}
          </button>
        </form>
      </div>
      {state && !state.ok ? <p className="text-sm text-danger">{state.error}</p> : null}
      {shown ? <LabTable report={shown} now={now} /> : <p className="text-sm text-fog">Aún no ha corrido.</p>}
    </div>
  );
}

function LabTable({ report, now }: { report: LabReport; now: Date }) {
  const hidden = report.rankings[0]?.hidden ?? 0;
  return (
    <>
      <p className="text-sm text-fog tabular-nums">
        {report.accounts === 0
          ? `Ninguna cuenta tiene ${report.minSaved} títulos guardados todavía.`
          : `${numberFormat.format(report.accounts)} ${report.accounts === 1 ? "cuenta" : "cuentas"} · ${numberFormat.format(hidden)} títulos escondidos · entre ${numberFormat.format(report.poolSize)} por cuenta`}
        {report.skipped > 0 ? ` · ${report.skipped} sin probar por tiempo` : ""}
        {" · "}
        {relativeTimeEs(new Date(report.ranAt), now)}
      </p>
      {report.accounts > 0 ? (
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="text-fog">
              <th scope="col" className={cn(th, "text-left")}>
                Orden
              </th>
              <th scope="col" className={cn(th, "px-2 text-right")}>
                Top 3
              </th>
              <th scope="col" className={cn(th, "px-2 text-right")}>
                1.ª pantalla
              </th>
              <th scope="col" className={cn(th, "pl-2 text-right")}>
                Top 50
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rankings.map((row) => (
              <tr key={row.id} className="text-paper">
                <th scope="row" className={cn(td, "text-left font-normal")}>
                  {row.label}
                </th>
                <td className={cn(td, "px-2 text-right")}>{row.top3}</td>
                <td className={cn(td, "px-2 text-right font-semibold")}>{row.firstScreen}</td>
                <td className={cn(td, "pl-2 text-right")}>{row.top50}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <p className="text-xs text-faint">1.ª pantalla = los primeros 24. Solo conteos: ningún título ni cuenta sale de aquí.</p>
    </>
  );
}
