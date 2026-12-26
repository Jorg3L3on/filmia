import type { PideDetails, PideLine, PideTitle } from "@/lib/pide/engine";
import type { PedidoSummary } from "@/lib/pide/pedidos";

export const PIDE_FAILED = "No pude pensar en algo ahora. Intenta otra vez en un momento.";

export type PideHandlers = {
  onTitle: (title: PideTitle) => void;
  onDetails: (key: string, details: PideDetails) => void;
  onDone: (source: "claude" | "tmdb", pedido: PedidoSummary | null) => void;
};

/**
 * One request to /api/para-ti/pide, read as NDJSON: each checked title as it arrives, then what
 * its card draws, then how it ended. Resolves to an error message, or null when it went well.
 */
export const streamPide = async (body: Record<string, unknown>, handlers: PideHandlers): Promise<string | null> => {
  try {
    const response = await fetch("/api/para-ti/pide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      return response.status === 429 && data?.error ? data.error : PIDE_FAILED;
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let failed: string | null = null;
    const read = (raw: string) => {
      if (!raw.trim()) return;
      const line = JSON.parse(raw) as PideLine;
      if (line.type === "title") handlers.onTitle(line.title);
      else if (line.type === "details") handlers.onDetails(line.key, line.details);
      else if (line.type === "done") handlers.onDone(line.source, line.pedido ?? null);
      else failed = line.error;
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(read);
    }
    read(buffer);
    return failed;
  } catch {
    return PIDE_FAILED;
  }
};
