import { Button } from "@/components/Button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center px-4 py-10">
      <div className="vidrio-panel w-full space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl text-paper">Página no encontrada</h1>
        <p className="text-[15px] leading-relaxed text-fog">
          Esta escena se perdió en el corte final. Puede que el enlace esté mal escrito o que ya no exista.
        </p>
        <Button href="/" size="lg" className="mt-2 w-full">
          Volver a Inicio
        </Button>
      </div>
    </div>
  );
}
