import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, asc, eq } from "drizzle-orm";
import { moveTitleToList, removeTitleFromList, restoreTitleToList, undoMoveToList } from "@/app/actions/lists";
import { db, listItems, listMembers } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { readListUndo, signListUndo } from "@/lib/list-undo";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";

describeWithDb("FIL-146 · «Quitar de la lista» can be undone", () => {
  const seed = seeder("t-fil146");
  let owner = "";
  let editor = "";
  let listId = "";
  const films: { titleId: string; catalogId: string }[] = [];

  const rows = () => db.query.listItems.findMany({ where: eq(listItems.listId, listId), orderBy: [asc(listItems.position)] });

  before(async () => {
    owner = await seed.user("Dueña");
    editor = await seed.user("Editor");
    listId = await seed.collection(owner, "Con orden", [{ userId: editor, role: "EDITOR" }]);
    for (const [position, name] of ["uno", "dos", "tres"].entries()) {
      const { catalogId } = await seed.film({ name });
      films.push({ catalogId, titleId: await seed.title(owner, catalogId) });
      await db.insert(listItems).values({ listId, catalogId, position, addedByUserId: owner, queueNote: `nota ${name}` });
    }
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("the title returns to its place, with its note, date and who added it", async () => {
    const start = await rows();
    const { undo } = await runAsUser(owner, () => removeTitleFromList(listId, films[1]!.titleId));
    assert.ok(undo);
    assert.equal((await rows()).length, 2);
    assert.deepEqual(await runAsUser(owner, () => restoreTitleToList(undo)), { ok: true });
    assert.deepEqual(await rows(), start);
    // Twice (a double tap) leaves one row.
    assert.deepEqual(await runAsUser(owner, () => restoreTitleToList(undo)), { ok: true });
    assert.deepEqual(await rows(), start);
  });

  it("removing a title that is not there gives nothing to undo", async () => {
    const other = await seed.film({ name: "ajena" });
    const titleId = await seed.title(owner, other.catalogId);
    assert.deepEqual(await runAsUser(owner, () => removeTitleFromList(listId, titleId)), { undo: null });
  });

  it("only the person who removed it can undo, with the words the server signed, for a while", async () => {
    const [first] = await rows();
    const row = { ...first!, addedAt: first!.addedAt.toISOString(), chosenAt: null };
    const token = signListUndo(row, owner)!;
    assert.equal(readListUndo(token, owner)?.catalogId, row.catalogId);
    assert.equal(readListUndo(token, editor), null);
    const [body, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ row: { ...row, addedByUserId: editor }, until: Date.now() + 1e6 })).toString("base64url");
    assert.equal(readListUndo(`${forged}.${mac}`, owner), null);
    assert.equal(readListUndo(body, owner), null);
    assert.equal(readListUndo(token, owner, Date.now() + 2 * 60 * 60 * 1000), null);
  });

  it("«Mover a otra lista» puts it there and takes it from here; «Deshacer» brings back both", async () => {
    const start = await rows();
    const film = films[0]!;
    const otherId = await seed.collection(owner, "Destino", []);
    const inOther = () => db.query.listItems.findMany({ where: eq(listItems.listId, otherId) });

    const moved = await runAsUser(owner, () => moveTitleToList(listId, film.titleId, otherId));
    assert.ok(moved.ok && moved.undo && moved.added);
    assert.equal(moved.listName, "Destino");
    assert.deepEqual((await inOther()).map((row) => row.catalogId), [film.catalogId]);
    assert.equal((await rows()).some((row) => row.catalogId === film.catalogId), false);

    assert.deepEqual(await runAsUser(owner, () => undoMoveToList(moved.undo!, film.titleId, otherId)), { ok: true });
    assert.deepEqual(await rows(), start);
    assert.equal((await inOther()).length, 0);
  });

  it("a move to a list that is not yours changes nothing", async () => {
    const start = await rows();
    const notMine = await seed.collection(editor, "Ajena", []);
    const moved = await runAsUser(owner, () => moveTitleToList(listId, films[0]!.titleId, notMine)).catch(() => ({ ok: false }));
    assert.equal(moved.ok, false);
    assert.deepEqual(await rows(), start);
  });

  it("someone taken out of the list meanwhile cannot put it back", async () => {
    const { undo } = await runAsUser(editor, () => removeTitleFromList(listId, films[2]!.catalogId));
    await db.delete(listMembers).where(and(eq(listMembers.listId, listId), eq(listMembers.userId, editor)));
    const result = await runAsUser(editor, () => restoreTitleToList(undo!)).catch(() => ({ ok: false }));
    assert.equal(result.ok, false);
    assert.equal((await rows()).length, 2);
  });
});
