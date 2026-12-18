import type { Notice } from "./notices";

/** FIL-I83-4 · one notice: what happened and what to do. */
export function NoticeBox({ notice, children }: { notice: Notice; children?: React.ReactNode }) {
  const urgent = notice.kind === "sin-conexion" || notice.kind === "no-guardado";
  return (
    <div role={urgent ? "alert" : "status"} data-aviso={notice.kind} className="flex flex-col gap-2 rounded-2xl border p-4 text-sm">
      <p className="font-medium">{notice.title}</p>
      <p className="opacity-80">{notice.body}</p>
      {children}
    </div>
  );
}
