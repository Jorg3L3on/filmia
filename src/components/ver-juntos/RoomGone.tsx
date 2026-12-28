import { NoticeBox } from "@/app/ver-juntos/deslizar/NoticeBox";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { VER_JUNTOS_PATH } from "@/lib/ver-juntos/core";

/** FIL-141 · the same notice, with a way out, on every screen of a room that is not there for this person. */
export function RoomGone({ title, signedIn }: { title: string; signedIn: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={title} backHref={signedIn ? VER_JUNTOS_PATH : undefined} backLabel="Volver a Ver juntos" />
      <NoticeBox
        notice={{
          kind: "sin-sala",
          title: "Esta sala ya no está disponible",
          body: "Las salas duran 48 horas. Pudo caducar, la cerraron o el enlace es de otra persona.",
        }}
      >
        <Button href={signedIn ? VER_JUNTOS_PATH : "/registro"} className="mt-2 w-full">
          {signedIn ? "Ir a Ver juntos" : "Crear cuenta en Filmia"}
        </Button>
      </NoticeBox>
    </div>
  );
}
