import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { DEFAULT_AI_SETTING } from "@/lib/tone/ai-reader";

const NOW = new Date("2026-11-29T18:00:00Z");
const render = (setting: Partial<typeof DEFAULT_AI_SETTING>, hasKey = true) =>
  renderToStaticMarkup(
    createElement(AdminPanel, {
      usage: null,
      users: { rows: [], lastActiveMissing: false },
      now: NOW,
      risometro: { setting: { ...DEFAULT_AI_SETTING, ...setting }, hasKey, poolTitles: 2762, aiTitles: 140, model: "claude-haiku-5-5" },
    }),
  );

describe("/admin Risómetro card (FIL-I62-2)", () => {
  it("shows the switch, the state and how many titles each reader scored", () => {
    const off = render({});
    assert.match(off, /Risómetro · lector IA/);
    assert.match(off, /Apagado/);
    assert.match(off, /140 de 2,762 títulos leídos por IA/);
    assert.match(off, /Encender lector IA/);
    const on = render({ enabled: true, batchId: "batch_1", submittedAt: "2026-11-29T15:30:00Z" });
    assert.match(on, /Encendido/);
    assert.match(on, /claude-haiku-5-5/);
    assert.match(on, /Lote en camino/);
    assert.match(on, /Apagar lector IA/);
  });

  it("says why it is not sending: paused by Anthropic, or no key", () => {
    const paused = render({ enabled: true, pausedReason: "Anthropic 400: Your credit balance is too low" });
    assert.match(paused, /Pausado por Anthropic/);
    assert.match(paused, /credit balance is too low/);
    assert.match(paused, /Encender lector IA/);
    assert.match(render({ enabled: true }, false), /Sin llave/);
  });

  it("is absent when the status could not be read", () => {
    const html = renderToStaticMarkup(
      createElement(AdminPanel, { usage: null, users: { rows: [], lastActiveMissing: false }, now: NOW, risometro: null }),
    );
    assert.doesNotMatch(html, /Risómetro/);
  });
});
