import { qr } from "@/lib/juegos/sala/qr";

/** The room's link as a QR code, drawn as one path. Nothing when the link is too long for it. */
export const Qr = ({ texto, className }: { texto: string; className?: string }) => {
  const modulos = qr(texto);
  if (!modulos) return null;
  const lado = modulos.length;
  const trazo = modulos.flatMap((fila, y) => fila.flatMap((oscuro, x) => (oscuro ? [`M${x} ${y}h1.02v1.02h-1.02z`] : []))).join("");
  return (
    <svg viewBox={`0 0 ${lado} ${lado}`} role="img" aria-label="Código QR para entrar a la sala" className={className} shapeRendering="crispEdges">
      <path fill="#14181d" d={trazo} />
    </svg>
  );
};
