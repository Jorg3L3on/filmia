import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { migratePlan } from "./migrate-on-deploy-plan";

const URL_A = "postgresql://u:p@ep-a.neon.tech/neondb?sslmode=require";
const URL_B = "postgresql://u:p@ep-a-pooler.neon.tech/neondb?sslmode=require";

describe("migratePlan (FIL-49)", () => {
  it("skips without VERCEL_ENV (local and CI builds)", () => {
    assert.equal(migratePlan({ DATABASE_URL: URL_B }).action, "skip");
  });

  it("skips preview and development builds", () => {
    for (const VERCEL_ENV of ["preview", "development"]) {
      assert.equal(migratePlan({ VERCEL_ENV, DATABASE_URL: URL_B }).action, "skip");
    }
  });

  it("prefers the unpooled URL in production", () => {
    const plan = migratePlan({ VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: URL_A, DATABASE_URL: URL_B });
    assert.deepEqual(plan, { action: "migrate", source: "DATABASE_URL_UNPOOLED", url: URL_A });
  });

  it("falls back to DATABASE_URL when the unpooled one is missing or blank", () => {
    const plan = migratePlan({ VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: "  ", DATABASE_URL: `"${URL_B}"` });
    assert.deepEqual(plan, { action: "migrate", source: "DATABASE_URL", url: URL_B });
  });

  it("fails loudly, naming the variable and no secret, when nothing is set", () => {
    const plan = migratePlan({ VERCEL_ENV: "production" });
    assert.equal(plan.action, "fail");
    assert.match(plan.action === "fail" ? plan.message : "", /DATABASE_URL_UNPOOLED/);
  });

  it("fails without leaking the value when the URL is not postgres", () => {
    const plan = migratePlan({ VERCEL_ENV: "production", DATABASE_URL_UNPOOLED: "mysql://u:secret@host/db" });
    assert.equal(plan.action, "fail");
    const message = plan.action === "fail" ? plan.message : "";
    assert.ok(!message.includes("secret") && !message.includes("host"), message);
  });
});
