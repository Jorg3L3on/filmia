import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { DEFAULT_AI_LIMITS } from "@/lib/ai/limits";
import { DEFAULT_AI_SWITCH, type AiSwitch } from "@/lib/ai/switch";
import { DEFAULT_AI_SETTING, type AiReaderSetting } from "@/lib/tone/ai-reader";

const NOW = new Date("2026-11-29T18:00:00Z");
const render = (master: Partial<AiSwitch>, setting: Partial<AiReaderSetting> = {}, hasKey = true) =>
  renderToStaticMarkup(
    createElement(AdminPanel, {
      usage: null,
      users: { rows: [], lastActiveMissing: false },
      now: NOW,
      ai: {
        master: { ...DEFAULT_AI_SWITCH, ...master },
        setting: { ...DEFAULT_AI_SETTING, ...setting },
        hasKey,
        poolTitles: 2762,
        aiTitles: 140,
        model: "claude-haiku-5-5",
      },
    }),
  );

describe("/admin AI card (FIL-55)", () => {
  it("shows one switch for all AI, its state, and the tone reader under it", () => {
    const off = render({});
    assert.match(off, /Inteligencia artificial · Claude/);
    assert.match(off, /Apagada/);
    assert.match(off, /140 de 2,762 títulos leídos por Claude/);
    assert.match(off, /Encender la IA/);
    assert.match(off, /usa solo las reglas/);
    assert.doesNotMatch(off, /Ris[oó]metro/i);
    const on = render({ enabled: true }, { batchId: "batch_1", submittedAt: "2026-11-29T15:30:00Z" });
    assert.match(on, /Encendida/);
    assert.match(on, /claude-haiku-5-5/);
    assert.match(on, /Lote en camino/);
    assert.match(on, /Apagar la IA/);
  });

  it("says why nothing is sent: paused by Anthropic, or no key", () => {
    const paused = render({ enabled: true, pausedReason: "Anthropic 400: Your credit balance is too low" });
    assert.match(paused, /Pausada por Anthropic/);
    assert.match(paused, /credit balance is too low/);
    assert.match(paused, /Encender la IA/);
    assert.match(render({ enabled: true }, {}, false), /Sin llave/);
  });

  it("shows how many people have a «Tu gusto» portrait and when the job last ran (FIL-I64-3)", () => {
    const html = renderToStaticMarkup(
      createElement(AdminPanel, {
        usage: null,
        users: { rows: [], lastActiveMissing: false },
        now: NOW,
        ai: { master: { ...DEFAULT_AI_SWITCH, enabled: true }, setting: DEFAULT_AI_SETTING, hasKey: true, poolTitles: 1, aiTitles: 1, model: "m" },
        gusto: { people: 12, lastSentAt: "2026-11-29T16:00:00Z", lastCollectedAt: null, waiting: true },
      }),
    );
    assert.match(html, /Tu gusto · retratos/);
    assert.match(html, /12 personas con retrato/);
    assert.match(html, /Última corrida .*lote en camino/);
  });

  it("shows the ADN readings and the agreement figure (FIL-I65-2)", () => {
    const base = {
      usage: null,
      users: { rows: [], lastActiveMissing: false },
      now: NOW,
      ai: { master: { ...DEFAULT_AI_SWITCH, enabled: true }, setting: DEFAULT_AI_SETTING, hasKey: true, poolTitles: 1, aiTitles: 1, model: "m" },
    };
    const adn = { read: 6200, pending: 3055, agreement: null, waiting: true, lastSentAt: "2026-11-30T16:00:00Z", model: "claude-haiku-5-5" };
    const pending = renderToStaticMarkup(createElement(AdminPanel, { ...base, adn }));
    assert.match(pending, /ADN · rasgos de cada título/);
    assert.match(pending, /6,200 de 9,255 leídos · faltan 3,055/);
    assert.match(pending, /Lote en camino/);
    assert.match(pending, /se mide una vez, con 200 títulos/);
    const agreement = { at: "2026-11-30T16:00:00Z", schemaVersion: 1, model: "claude-sonnet-5-5", titles: 200, meanR: 0.874, mad: 7.6, perTrait: [] };
    const done = renderToStaticMarkup(createElement(AdminPanel, { ...base, adn: { ...adn, pending: 0, waiting: false, agreement } }));
    assert.match(done, /Todo leído/);
    assert.match(done, /correlación 0\.87 · diferencia media 7\.6 puntos/);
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
      ai: { master: { ...DEFAULT_AI_SWITCH, enabled: true }, setting: DEFAULT_AI_SETTING, hasKey: true, poolTitles: 1, aiTitles: 1, model: "m" },
    };
    const on = renderToStaticMarkup(createElement(AdminPanel, { ...base, limits: { ...DEFAULT_AI_LIMITS, limited: true } }));
    assert.match(on, /Límites por noche/);
    assert.match(on, /Aplicar límites/);
    assert.match(on, /name="portraits.maxTokens"[^>]*value="16000"|value="16000"[^>]*name="portraits.maxTokens"/);
    assert.match(on, /Cada noche envía hasta 2,000 títulos/);
    // FIL-59: no row means no limits.
    const off = renderToStaticMarkup(createElement(AdminPanel, base));
    assert.match(off, /Sin límites: cada respuesta puede usar hasta 64,000 tokens/);
    assert.match(off, /Cada noche envía hasta 100,000 títulos/);
  });
});
