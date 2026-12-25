import "@/components/juegos/portada/extras.css";
import Link from "next/link";
import { NavLabel } from "@/components/NavOriginTracker";
import { BackDisc } from "@/components/PageHeader";
import { AbrirSala } from "@/components/juegos/sala/AbrirSala";
import { APE_GAME_ID } from "@/lib/juegos/a-poco-existe/core";
import { JUEGOS_PATH } from "@/lib/juegos/core";
import { salas } from "@/lib/juegos/sala/salas";
import { requireUserId } from "@/lib/session";
import { focusRing } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "¿A poco existe?" } as const;

const PASOS = [
  ["Abre la sala aquí", "En la tele, una compu o una tableta: es la pantalla que todos van a ver."],
  ["Cada quien entra con su teléfono", "Escanean el código o escriben la clave. Nadie necesita cuenta. Tú también entras con el tuyo si quieres jugar."],
  ["Inventen y adivinen", "Cada quien inventa dos películas. Luego salen revueltas con películas de verdad que suenan a invento, y todos votan cuál existe."],
] as const;

/**
 * «¿A poco existe?» (FIL-121): the door of the game in Extras, the same shape as the door of «Así le
 * pusieron». The game itself is played in a room (`/extras/sala/[clave]` on the shared screen,
 * `/sala/[clave]` on each phone).
 */
export default async function APocoExistePage() {
  const abierta = await salas.mia(await requireUserId());
  return (
    <div className="relative isolate mx-auto flex w-full max-w-md flex-col gap-6 pb-10">
      <div className="ex-ambiente" data-tinte="a-poco-existe" aria-hidden="true" />
      <NavLabel label="¿A poco existe?" />
      <div className="flex items-center gap-3">
        <BackDisc href={JUEGOS_PATH} label="Volver a Extras" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ffc9b1]">Extras · de 3 a 8 personas</p>
          <h1 className="font-serif text-[1.9rem] font-semibold leading-none text-paper">¿A poco existe?</h1>
        </div>
      </div>
      <p className="text-base leading-snug text-fog">Sale una película con su trama. ¿Existe de verdad, o la inventó alguien de aquí? Un punto por atinarle, y uno por cada persona que se crea las tuyas.</p>
      <ol className="flex flex-col border-b border-line">
        {PASOS.map(([titulo, texto], index) => (
          <li key={titulo} className="flex gap-3 border-t border-line py-3">
            <span className="font-serif text-2xl font-semibold leading-none text-[#ffc9b1]">{index + 1}</span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="text-base font-semibold text-paper">{titulo}</b>
              <span className="text-sm leading-snug text-fog">{texto}</span>
            </span>
          </li>
        ))}
      </ol>
      {abierta ? (
        <div className="flex flex-col gap-3">
          <Link href={`/extras/sala/${abierta}`} data-sala="volver" className={`ex-cristal ex-boton w-full ${focusRing}`}>
            Volver a tu sala {abierta}
          </Link>
          <AbrirSala juego={APE_GAME_ID} otra />
        </div>
      ) : (
        <AbrirSala juego={APE_GAME_ID} />
      )}
      <p className="text-sm text-fog">Una partida dura unos 15 minutos. La sala se cierra sola a las cuatro horas.</p>
    </div>
  );
}
