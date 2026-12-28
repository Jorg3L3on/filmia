import assert from "node:assert/strict";
import { after, it } from "node:test";
import { eq } from "drizzle-orm";
import { db, listInvites, listMembers, lists } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { describeWithDb } from "@/lib/test-support/local-db";
import { seeder } from "@/lib/test-support/seed";
import { hashInviteToken } from "@/lib/list-invites-core";
import { listOfMemberByInvite } from "./ya-dentro";

describeWithDb("a used invitation still opens the list for whoever is on it (FIL-141)", () => {
  const seed = seeder("fil-141-dentro");
  const listId = "fil-141-dentro-lista";
  const token = "f".repeat(43);
  after(async () => {
    await db.delete(lists).where(eq(lists.id, listId));
    await seed.cleanup();
    await closeLocalPg();
  });

  it("gives the list to a member and nothing to anyone else", async () => {
    const [owner, member, stranger] = [await seed.user("Dueña"), await seed.user("Miembro"), await seed.user("Extraño")];
    await db.insert(lists).values({ id: listId, userId: owner, name: "fil-141 lista", kind: "COLLECTION" });
    await db.insert(listMembers).values({ listId, userId: member, role: "EDITOR" });
    await db.insert(listInvites).values({ id: "fil-141-dentro-enlace", listId, kind: "PERSONAL", role: "EDITOR", tokenHash: hashInviteToken(token), createdByUserId: owner, maxUses: 1, usedCount: 1 });
    assert.equal(await listOfMemberByInvite(token, member), listId);
    assert.equal(await listOfMemberByInvite(token, owner), listId);
    assert.equal(await listOfMemberByInvite(token, stranger), null);
    assert.equal(await listOfMemberByInvite("a".repeat(43), member), null);
    assert.equal(await listOfMemberByInvite("corto", member), null);
  });
});
