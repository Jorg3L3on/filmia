import type { Notice } from "./notices";

/** FIL-I83-4 · one notice: what happened and what to do. */
export function NoticeBox({ notice, children }: { notice: Notice; children?: React.ReactNode }) {
  const urgent = notice.kind === "sin-conexion" || notice.kind === "no-guardado";
  return (
    <div role={urgent ? "alert" : "status"} data-aviso={notice.kind} className="vj-panel flex flex-col gap-1 px-4 py-3 text-sm">
      <p className="font-semibold text-paper">{notice.title}</p>
      <p className="text-[#d3d9de]">{notice.body}</p>
      {children}
    </div>
  );
}
