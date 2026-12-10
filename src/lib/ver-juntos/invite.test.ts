import "@/lib/test-support/node-async-local-storage";

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db, verJuntosRooms } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { ROOM_TTL_HOURS } from "@/lib/ver-juntos/core";
import { createRoomInvite, hashInviteToken, inviteLinkPath, joinRoomByToken, readInvite } from "@/lib/ver-juntos/invite";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";

/** FIL-I68-2 · the one-use link of a room: 48 hours, used once, a clear reason when it fails. */
describeWithDb("Ver juntos invite (FIL-I68-2)", () => {
  const seed = seeder("t-vj-invite");
  const t0 = new Date("2031-05-10T18:00:00Z");
  const roomIds: string[] = [];
  let host = "";
  let other = "";

  before(async () => {
    host = await seed.user("Host");
    other = await seed.user("Otra");
  });
  after(async () => {
    if (roomIds.length) await db.delete(verJuntosRooms).where(inArray(verJuntosRooms.id, roomIds));
    await seed.cleanup();
    await closeLocalPg();
  });

  const make = async () => {
    const made = await createRoomInvite(host, t0);
    roomIds.push(made.roomId);
    return made;
  };

  it("creates a room whose link lasts 48 hours and stores only the hash", async () => {
    const made = await make();
    assert.equal(made.path, inviteLinkPath(made.token));
    const row = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, made.roomId) });
    assert.equal(row?.hostUserId, host);
    assert.equal(row?.tokenHash, hashInviteToken(made.token));
    assert.notEqual(row?.tokenHash, made.token);
    assert.equal(row!.expiresAt.getTime() - t0.getTime(), ROOM_TTL_HOURS * 3_600_000);
  });

  it("lets a guest without an account join once; the second open says it was used", async () => {
    const made = await make();
    assert.equal((await readInvite(made.token, t0)).state, "abierto");
    const first = await joinRoomByToken(made.token, { guestKey: "k-fil-i68-2-a" }, t0);
    assert.deepEqual(first, { ok: true, roomId: made.roomId });
    const second = await joinRoomByToken(made.token, { guestKey: "k-fil-i68-2-b" }, t0);
    assert.deepEqual(second, { ok: false, reason: "usado" });
    assert.equal((await readInvite(made.token, t0)).state, "usado");
  });

  it("joins a signed-in guest by user id", async () => {
    const made = await make();
    const res = await joinRoomByToken(made.token, { userId: other }, t0);
    assert.equal(res.ok, true);
    const row = await db.query.verJuntosRooms.findFirst({ where: eq(verJuntosRooms.id, made.roomId) });
    assert.equal(row?.guestUserId, other);
    assert.ok(row?.joinedAt);
  });

  it("refuses an expired link, the host's own link and unknown tokens", async () => {
    const made = await make();
    const late = new Date(t0.getTime() + ROOM_TTL_HOURS * 3_600_000);
    assert.deepEqual(await joinRoomByToken(made.token, { guestKey: "k-fil-i68-2-c" }, late), { ok: false, reason: "caducado" });
    assert.deepEqual(await joinRoomByToken(made.token, { userId: host }, t0), { ok: false, reason: "propio" });
    assert.equal((await readInvite(made.token, t0)).state, "abierto");
    assert.deepEqual(await joinRoomByToken("x".repeat(43), { guestKey: "k" }, t0), { ok: false, reason: "no-existe" });
    assert.deepEqual(await joinRoomByToken("short", { guestKey: "k" }, t0), { ok: false, reason: "no-existe" });
  });

  it("lets only one of two simultaneous guests in", async () => {
    const made = await make();
    const results = await Promise.all([
      joinRoomByToken(made.token, { guestKey: "k-fil-i68-2-d" }, t0),
      joinRoomByToken(made.token, { guestKey: "k-fil-i68-2-e" }, t0),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1);
  });
});
