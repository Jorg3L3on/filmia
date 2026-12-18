import { describeWithDb } from "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db, lists, users } from "@/db";
import { assertLocalDatabase, assertTestEmail, seedTestAccount } from "./seed-admin-core";

describe("assertTestEmail (FIL-85)", () => {
  it("accepts a reserved .test address and lowercases it", () => {
    assert.equal(assertTestEmail("  Admin@Auditoria.TEST "), "admin@auditoria.test");
  });

  it("refuses an address outside the .test domain", () => {
    for (const email of ["jorge@gmail.com", "admin@auditoria.test.com", "admin@test", "test@example.com", "", "sin-arroba.test"]) {
      assert.throws(() => assertTestEmail(email), /\.test/, email);
    }
  });
});

describe("assertLocalDatabase (FIL-85)", () => {
  it("accepts the local Postgres", () => {
    assert.doesNotThrow(() => assertLocalDatabase(["postgresql://u@localhost:5432/filmia_demo_x", undefined]));
  });

  it("refuses Neon, any other host and a missing URL", () => {
    assert.throws(() => assertLocalDatabase(["postgresql://u@ep-a.neon.tech/neondb"]), /no es el Postgres local/);
    assert.throws(() => assertLocalDatabase(["postgresql://u@localhost/x", "postgresql://u@db.example.com/x"]), /local/);
    assert.throws(() => assertLocalDatabase([undefined, " "]), /DATABASE_URL/);
  });
});

describeWithDb("seedTestAccount creates an onboarded .test account, safe to run twice (FIL-85)", () => {
  const email = "fil-85-admin@auditoria.test";

  after(async () => {
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    const ids = rows.map((row) => row.id);
    if (ids.length > 0) {
      await db.delete(lists).where(inArray(lists.userId, ids));
      await db.delete(users).where(inArray(users.id, ids));
    }
  });

  it("creates the user once and reports nothing new on the second run", async () => {
    const first = await seedTestAccount(email.toUpperCase());
    assert.equal(first.created, true);

    const second = await seedTestAccount(email);
    assert.equal(second.created, false);
    assert.equal(second.id, first.id);

    const rows = await db.select().from(users).where(eq(users.email, email));
    assert.equal(rows.length, 1);
    assert.ok(rows[0].onboardedAt, "onboarded, so /admin is not sent to /bienvenida");

    const own = await db.select({ slug: lists.slug }).from(lists).where(eq(lists.userId, first.id));
    assert.ok(own.length > 0, "has its default lists like any new account");
  });

  it("refuses a non-test address before touching the database", async () => {
    await assert.rejects(() => seedTestAccount("alguien@gmail.com"), /\.test/);
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, "alguien@gmail.com"));
    assert.equal(rows.length, 0);
  });
});
