import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { decodeCursor, encodeCursor } from "./cursor";

const env = process.env as Record<string, string | undefined>;
const saved = { secret: env.AUTH_SECRET, nodeEnv: env.NODE_ENV };

describe("MCP cursor secret (FIL-54)", () => {
  afterEach(() => {
    env.AUTH_SECRET = saved.secret;
    env.NODE_ENV = saved.nodeEnv;
  });

  it("refuses to sign in production without AUTH_SECRET: no known fallback key", () => {
    delete env.AUTH_SECRET;
    env.NODE_ENV = "production";
    assert.throws(() => encodeCursor("k", 10), /AUTH_SECRET/);
  });

  it("a cursor signed with one secret is rejected under another", () => {
    env.NODE_ENV = "production";
    env.AUTH_SECRET = "secret-one";
    const cursor = encodeCursor("k", 10);
    assert.equal(decodeCursor("k", cursor), 10);
    env.AUTH_SECRET = "secret-two";
    assert.throws(() => decodeCursor("k", cursor));
  });
});
