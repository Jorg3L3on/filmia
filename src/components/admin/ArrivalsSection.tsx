import { cn } from "@/lib/cn";

/** FIL-IDEA42 · the «Recién llegó» card of /admin, in its own file so step 5 can grow it. Same look as AdminPanel's cards. */
const numberFormat = new Intl.NumberFormat("en-US");
const sectionTitle = "text-[13px] font-semibold uppercase tracking-[0.06em] text-fog";
const card = "flex flex-col gap-2.5 rounded-2xl border border-line bg-well p-4";

/** FIL-I75-4 · how many arrivals «Recién llegó» got from the daily availability check this week. */
export function ArrivalsSection({ arrivals }: { arrivals: number | null }) {
  return (
    <section aria-labelledby="admin-llegadas" className="flex flex-col gap-3">
      <h2 id="admin-llegadas" className={sectionTitle}>
        Recién llegó
      </h2>
      <div className={cn(card, "md:max-w-sm")}>
        <span className="font-semibold text-paper">Llegadas notadas esta semana</span>
        {arrivals == null ? (
          <p className="text-[13px] text-fog">No se pudo leer el catálogo.</p>
        ) : (
          <>
            <p className="text-[1.75rem] font-semibold tabular-nums text-paper">
              {numberFormat.format(arrivals)}{" "}
              <span className="text-base font-normal text-fog">{arrivals === 1 ? "título" : "títulos"}</span>
            </p>
            <p className="text-[13px] text-fog">
              Títulos que llegaron a una plataforma en México en los últimos 7 días, según la revisión diaria.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
