import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { SharePage } from "@/components/share/SharePage";
import { auth } from "@/lib/session";

export const metadata: Metadata = { title: "Enlace no disponible", robots: { index: false, follow: false } };

/** A shared link that no longer works says so, with a way in for people with and without an account. */
export default async function ShareNotFound() {
  const signedIn = Boolean((await auth())?.user?.id);
  return (
    <SharePage hideFooter>
      <div className="vidrio-panel mt-[8dvh] w-full max-w-md space-y-4 px-6 py-9 text-center">
        <h1 className="font-serif text-3xl leading-tight text-paper">Este enlace ya no está disponible</h1>
        <p className="text-[15px] leading-relaxed text-fog">Pide uno nuevo a quien te lo compartió.</p>
        <div className="flex flex-col gap-3 pt-2">
          {signedIn ? (
            <Button href="/" size="lg" className="w-full">
              Ir a Inicio
            </Button>
          ) : (
            <>
              <Button href="/registro" size="lg" className="w-full">
                Crear cuenta
              </Button>
              <Button href="/login" size="lg" variant="secondary" className="w-full">
                Entrar
              </Button>
            </>
          )}
        </div>
      </div>
    </SharePage>
  );
}
