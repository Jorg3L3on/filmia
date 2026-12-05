import "@/lib/test-support/node-async-local-storage";
import "@/lib/test-support/local-db";
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { and, eq } from "drizzle-orm";
import { toggleTitleInList } from "@/app/actions/lists";
import { changeMemberRole, removeListMember, toggleInvite } from "@/app/actions/list-sharing";
import { deletePushSubscription } from "@/app/actions/push";
import { updateWatchlistNote } from "@/app/actions/watchlist";
import { db, listItems, listMembers, pushSubscriptions } from "@/db";
import { closeLocalPg } from "@/db/local-pg";
import { GONE_COPY, isGone } from "@/lib/action-gone";
import { createListInvite } from "@/lib/list-invites";
import { createSavedView, loadSavedViews } from "@/lib/saved-views-store";
import { describeWithDb } from "@/lib/test-support/local-db";
import { runAsUser } from "@/lib/test-support/run-as-user";
import { seeder } from "@/lib/test-support/seed";
import { WATCHLIST_SLUG } from "@/lib/lists";

describeWithDb("FIL-38 · a double tap at the same time", () => {
  const seed = seeder("t-fil38");
  let owner = "";
  let listId = "";
  let titleId = "";
  let catalogId = "";

  before(async () => {
    owner = await seed.user("Dueña");
    const film = await seed.film({ name: "doble-toque" });
    catalogId = film.catalogId;
    titleId = await seed.title(owner, catalogId);
    listId = await seed.collection(owner, "Pareja");
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("two toggleTitleInList at once never fail, and leave the title at most once", async () => {
    const results = await Promise.allSettled([
      runAsUser(owner, () => toggleTitleInList(listId, titleId)),
      runAsUser(owner, () => toggleTitleInList(listId, titleId)),
    ]);
    assert.deepEqual(
      results.map((result) => result.status),
      ["fulfilled", "fulfilled"],
      JSON.stringify(results.map((result) => (result.status === "rejected" ? String(result.reason) : "ok"))),
    );
    const rows = await db.select().from(listItems).where(and(eq(listItems.listId, listId), eq(listItems.catalogId, catalogId)));
    assert.ok(rows.length <= 1);
  });

  it("two saves of the same view name at once leave one view", async () => {
    for (const pin of [false, true]) {
      const name = pin ? "Doble fijada" : "Doble vista";
      const results = await Promise.all([
        createSavedView(owner, { name, query: "kind=movie", pin }),
        createSavedView(owner, { name, query: "kind=movie", pin }),
      ]);
      assert.equal(results.filter((result) => result.ok).length, 1, name);
      assert.deepEqual(results.find((result) => !result.ok), { ok: false, error: "Ya tienes una vista con ese nombre." });
      assert.equal((await loadSavedViews(owner)).filter((view) => view.name === name).length, 1, name);
    }
    assert.equal((await loadSavedViews(owner)).filter((view) => view.pinned).length, 1);
  });
});

describeWithDb("FIL-39 · an action whose row is gone says so", () => {
  const seed = seeder("t-fil39");
  let owner = "";
  let member = "";
  let stranger = "";
  let listId = "";

  before(async () => {
    owner = await seed.user("Dueña");
    member = await seed.user("Miembro");
    stranger = await seed.user("Nadie");
    listId = await seed.collection(owner, "Compartida", [{ userId: member, role: "VIEWER" }]);
  });

  after(async () => {
    await seed.cleanup();
    await closeLocalPg();
  });

  it("updateWatchlistNote: only a title in Quiero ver is saved", async () => {
    const watched = await seed.film({ name: "ya-vista" });
    const watchedId = await seed.title(owner, watched.catalogId, { watchedAt: new Date() });
    const form = new FormData();
    form.set("queueNote", "x");
    assert.deepEqual(await runAsUser(owner, () => updateWatchlistNote(watchedId, form)), {
      ok: false,
      gone: true,
      error: GONE_COPY.watchlistItem,
    });

    const queued = await seed.film({ name: "en-cola" });
    const queuedId = await seed.title(owner, queued.catalogId);
    await seed.queue(owner, queued.catalogId);
    assert.equal(await runAsUser(owner, () => updateWatchlistNote(queuedId, form)), undefined);
    const watchlist = await seed.listOf(owner, WATCHLIST_SLUG);
    const [row] = await db.select().from(listItems).where(and(eq(listItems.listId, watchlist.id), eq(listItems.catalogId, queued.catalogId)));
    assert.equal(row?.queueNote, "x");
  });

  it("changeMemberRole and removeListMember: someone not on the list is «ya no está»", async () => {
    const role = await runAsUser(owner, () => changeMemberRole(listId, stranger, "EDITOR"));
    assert.ok(isGone(role) && role.error === GONE_COPY.member);
    const removed = await runAsUser(owner, () => removeListMember(listId, stranger));
    assert.ok(isGone(removed) && removed.error === GONE_COPY.member);

    assert.equal(await runAsUser(owner, () => changeMemberRole(listId, member, "EDITOR")), undefined);
    const [row] = await db.select().from(listMembers).where(and(eq(listMembers.listId, listId), eq(listMembers.userId, member)));
    assert.equal(row?.role, "EDITOR");
    assert.equal(await runAsUser(owner, () => removeListMember(listId, member)), undefined);
    const again = await runAsUser(owner, () => removeListMember(listId, member));
    assert.ok(isGone(again));
  });

  it("toggleInvite: an unknown link is «ya no existe», a real one switches", async () => {
    const unknown = await runAsUser(owner, () => toggleInvite(listId, "nope", true));
    assert.ok(isGone(unknown) && unknown.error === GONE_COPY.invite);

    const { invite } = await createListInvite({ listId, ownerId: owner, kind: "GROUP", role: "VIEWER", list: { kind: "COLLECTION", slug: null } });
    assert.equal(await runAsUser(owner, () => toggleInvite(listId, invite.id, true)), undefined);
    assert.equal(await runAsUser(owner, () => toggleInvite(listId, invite.id, false)), undefined);
  });

  it("deletePushSubscription: an unknown endpoint is not «ok»", async () => {
    assert.deepEqual(await runAsUser(owner, () => deletePushSubscription("https://fcm.googleapis.com/fcm/send/none")), {
      error: GONE_COPY.pushSubscription,
    });
    const endpoint = "https://fcm.googleapis.com/fcm/send/t-fil39";
    await db.insert(pushSubscriptions).values({ id: "t-fil39-push", userId: owner, endpoint, p256dh: "k", auth: "a" });
    assert.deepEqual(await runAsUser(owner, () => deletePushSubscription(endpoint)), { ok: true });
  });
});
