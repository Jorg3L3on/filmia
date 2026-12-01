import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pideVisible } from "@/lib/pide/store";

describe("pide · who sees the new Para ti", () => {
  const admins = "jefe@filmia.test";
  it("admins only by default: everyone else keeps the old session", () => {
    assert.equal(pideVisible({ email: "jefe@filmia.test" }, "admins", admins), true);
    assert.equal(pideVisible({ email: "otra@filmia.test" }, "admins", admins), false);
    assert.equal(pideVisible(null, "admins", admins), false);
  });
  it("everyone once /admin opens it", () => {
    assert.equal(pideVisible({ email: "otra@filmia.test" }, "everyone", admins), true);
  });
});
