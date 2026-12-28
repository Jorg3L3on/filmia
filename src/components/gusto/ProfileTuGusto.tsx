import Link from "next/link";
import { ProfileSection } from "@/components/profile/ProfileRows";
import { GUSTO_MIN_TITLES } from "@/lib/gusto/rules-portrait";
import { loadGustoView } from "@/lib/gusto/view";
import { requireUserId } from "@/lib/session";
import { buttonClass } from "@/lib/ui";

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
          <p className="text-sm text-fog">Todavía te conozco poco: con 20 títulos empiezo a notar lo tuyo.</p>
        ) : preview.length > 0 ? (
          <ul className="space-y-2">
            {preview.map((line) => (
              <li key={line.key} className="text-[14px] leading-snug text-paper">
                <span className="font-semibold">{line.name}</span>
                <span className="block text-sm text-fog">{line.evidence}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fog">Lo que Filmia entiende de lo que ves, y lo que nunca quieres que te muestre.</p>
        )}
        {never > 0 ? (
          <p className="text-sm text-fog">
            {never === 1 ? "1 cosa que nunca te mostramos" : `${never} cosas que nunca te mostramos`}
          </p>
        ) : null}
        <Link
          href="/perfil/gusto"
          className={buttonClass({ variant: "secondary", size: "lg", className: "h-auto! min-h-[50px] w-full gap-2 py-2 press-scale leading-snug" })}
        >
          Ver y corregir tu gusto
          <span aria-hidden="true">›</span>
        </Link>
      </div>
    </ProfileSection>
  );
};
