import "@/components/ver-juntos/ver-juntos.css";

/** Frame of Ver juntos: one narrow column (FIL-I83-3). <main> and its margins are the app's. */
export default function VerJuntosLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-col gap-6">{children}</div>;
}
