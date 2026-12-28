import { PageHeader } from "@/components/PageHeader";
import { GustoParaTi } from "@/components/gusto/GustoParaTi";
import { GustoScreen } from "@/components/gusto/GustoScreen";
import { dichoDeSenales } from "@/lib/filas/dicho";
import { loadSenales } from "@/lib/filas/senales";
import { loadPoolLanguages } from "@/lib/gusto/languages";
import { GUSTO_MIN_TITLES } from "@/lib/gusto/rules-portrait";
import { loadGustoView } from "@/lib/gusto/view";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tu gusto" } as const;

/**
 * «Tu gusto» (FIL-I64-2): what Filmia understands of what you watch, and your corrections. The
 * same screen shows the rules portrait or Claude's (FIL-I64-3); database only while rendering.
 */
export default async function GustoPage() {
  const userId = await requireUserId();
  const [view, languages, senales] = await Promise.all([loadGustoView(userId), loadPoolLanguages().catch(() => []), loadSenales(userId)]);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pb-10">
      <PageHeader
        eyebrow="Perfil"
        title="Tu gusto"
        description="Esto es lo que Filmia entiende de lo que ves. Corrige lo que no sea cierto."
        backHref="/perfil"
        backLabel="Volver a Perfil"
      />
      <GustoScreen view={view} languages={languages} few={view.size < GUSTO_MIN_TITLES} />
      <GustoParaTi lines={dichoDeSenales(senales, new Date())} />
      <p className="text-sm leading-snug text-fog">
        Para entenderte, Filmia lee tu historial: lo que viste, cómo lo calificaste y lo que guardaste.
      </p>
    </div>
  );
}
