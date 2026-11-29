import Link from "next/link";
import { ProfileSection } from "@/components/profile/ProfileRows";
import { cn } from "@/lib/cn";
import { GUSTO_MIN_TITLES } from "@/lib/gusto/rules-portrait";
import { loadGustoView } from "@/lib/gusto/view";
import { requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

/**
 * Perfil «Tu gusto» (FIL-I64-2): the first lines of what Filmia understands of you, and the way
 * into the full screen where you correct it. Database only.
 */
export const ProfileTuGusto = async () => {
  const userId = await requireUserId();
  const view = await loadGustoView(userId);
  const few = view.size < GUSTO_MIN_TITLES;
  const preview = view.tuyo.slice(0, 2);
  const never = view.nunca.filter((line) => line.state === "confirmed").length;
  return (
    <ProfileSection id="tu-gusto" title="Tu gusto">
      <div className="space-y-3">
        {few ? (
          <p className="text-[13px] text-fog">Todavía te conozco poco: con 20 títulos empiezo a notar lo tuyo.</p>
        ) : preview.length > 0 ? (
          <ul className="space-y-2">
            {preview.map((line) => (
              <li key={line.key} className="text-[14px] leading-snug text-paper">
                <span className="font-semibold">{line.name}</span>
                <span className="block text-[13px] text-fog">{line.evidence}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-fog">Lo que Filmia entiende de lo que ves, y lo que nunca quieres que te muestre.</p>
        )}
        {never > 0 ? (
          <p className="text-[13px] text-fog">
            {never === 1 ? "1 cosa que nunca te mostramos" : `${never} cosas que nunca te mostramos`}
          </p>
        ) : null}
        <Link
          href="/perfil/gusto"
          className={cn("press-scale flex items-center justify-between rounded-2xl border border-line px-4 py-3 text-[14px] text-paper", focusRing)}
        >
          Ver y corregir tu gusto
          <span aria-hidden="true">›</span>
        </Link>
      </div>
    </ProfileSection>
  );
};
