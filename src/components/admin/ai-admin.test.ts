import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { DEFAULT_AI_LIMITS } from "@/lib/ai/limits";
import { DEFAULT_AI_SWITCH, type AiSwitch } from "@/lib/ai/switch";

const NOW = new Date("2026-11-29T18:00:00Z");
const render = (master: Partial<AiSwitch>, hasKey = true) =>
  renderToStaticMarkup(
    createElement(AdminPanel, {
      usage: null,
      users: { rows: [], lastActiveMissing: false },
      now: NOW,
      ai: { master: { ...DEFAULT_AI_SWITCH, ...master }, hasKey },
    }),
  );

describe("/admin AI card (FIL-55)", () => {
  it("shows one switch for all AI and its state; the old tone reader is gone (FIL-I65-6)", () => {
    const off = render({});
    assert.match(off, /Inteligencia artificial · Claude/);
    assert.match(off, /Apagada/);
    assert.match(off, /Encender la IA/);
    assert.doesNotMatch(off, /Lector de tono|Ris[oó]metro/i);
    const on = render({ enabled: true });
    assert.match(on, /Encendida/);
    assert.match(on, /Apagar la IA/);
  });

  it("says why nothing is sent: paused by Anthropic, or no key", () => {
    const paused = render({ enabled: true, pausedReason: "Anthropic 400: Your credit balance is too low" });
    assert.match(paused, /Pausada por Anthropic/);
    assert.match(paused, /credit balance is too low/);
    assert.match(paused, /Encender la IA/);
    assert.match(render({ enabled: true }, false), /Sin llave/);
  });

  it("shows how many people have a «Tu gusto» portrait and when the job last ran (FIL-I64-3)", () => {
    const html = renderToStaticMarkup(
      createElement(AdminPanel, {
        usage: null,
        users: { rows: [], lastActiveMissing: false },
        now: NOW,
        ai: { master: { ...DEFAULT_AI_SWITCH, enabled: true }, hasKey: true },
        gusto: { people: 12, lastSentAt: "2026-11-29T16:00:00Z", lastCollectedAt: null, waiting: true },
      }),
    );
    assert.match(html, /Tu gusto · retratos/);
    assert.match(html, /12 personas con retrato/);
    assert.match(html, /Última corrida .*lote en camino/);
  });

  it("is absent when the status could not be read", () => {
    const html = renderToStaticMarkup(
      createElement(AdminPanel, { usage: null, users: { rows: [], lastActiveMissing: false }, now: NOW, ai: null }),
    );
    assert.doesNotMatch(html, /Inteligencia artificial/);
  });
  it("shows the per-job limits and their switch (FIL-56)", () => {
    const base = {
      usage: null,
      users: { rows: [], lastActiveMissing: false },
      now: NOW,
      ai: { master: { ...DEFAULT_AI_SWITCH, enabled: true }, hasKey: true },
    };
    const on = renderToStaticMarkup(createElement(AdminPanel, { ...base, limits: { ...DEFAULT_AI_LIMITS, limited: true } }));
    assert.match(on, /Límites por noche/);
    assert.match(on, /Aplicar límites/);
    assert.match(on, /name="portraits.maxTokens"[^>]*value="16000"|value="16000"[^>]*name="portraits.maxTokens"/);
    assert.doesNotMatch(on, /name="(tone|deals|proposals|adn)\./);
    // FIL-59: no row means no limits.
    const off = renderToStaticMarkup(createElement(AdminPanel, base));
    assert.match(off, /Sin límites: cada respuesta puede usar hasta 64,000 tokens/);
  });
});
