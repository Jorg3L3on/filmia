import assert from "node:assert/strict";
import { it } from "node:test";
import { CATALOG_ORDER_OPTIONS, LIST_ORDER_OPTIONS } from "@/lib/catalog-filters";

it("a list can always go back to «Como la armaste» (05-5), and the catalog has no such order", () => {
  assert.deepEqual(LIST_ORDER_OPTIONS[0], { id: null, label: "Como la armaste", icon: "queue" });
  assert.deepEqual(LIST_ORDER_OPTIONS.slice(1), [...CATALOG_ORDER_OPTIONS]);
  assert.ok(CATALOG_ORDER_OPTIONS.every((option) => option.id !== null));
});
