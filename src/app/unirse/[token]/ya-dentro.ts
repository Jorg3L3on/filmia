import { eq } from "drizzle-orm";
import { db, listInvites } from "@/db";
import { listAccessFor } from "@/lib/list-access";
import { hashInviteToken, isPlausibleInviteToken } from "@/lib/list-invites-core";

/**
 * FIL-141 · the list behind a link, used up or not, only for someone who is already on it; null for
 * anyone else, who must learn nothing from a link that no longer works.
 */
export const listOfMemberByInvite = async (token: string, userId: string): Promise<string | null> => {
  if (!isPlausibleInviteToken(token)) return null;
  const [invite] = await db
    .select({ listId: listInvites.listId })
    .from(listInvites)
    .where(eq(listInvites.tokenHash, hashInviteToken(token)))
    .limit(1);
  return invite && (await listAccessFor(invite.listId, userId)) ? invite.listId : null;
};
