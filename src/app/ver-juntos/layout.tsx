/** Frame of Ver juntos: one narrow column, no test tabs (FIL-I83-3). */
export default function VerJuntosLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">{children}</div>;
}
