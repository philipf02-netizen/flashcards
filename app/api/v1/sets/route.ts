import { apiKeyAuth, handler, HttpError, readJson } from "@/lib/server/auth";
import { createSet, listSets, logActivity } from "@/lib/server/data";
import { q } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** GET: the student's sets with all cards. */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  return { sets: await listSets(key.student_id) };
});

/** POST: add a practice set to the student's account (key needs write access). */
export const POST = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  if (!key.can_write) throw new HttpError(403, "This key is read-only. Create a key with “can add practice sets” turned on.");
  const b = await readJson<{ title?: unknown; description?: unknown; cards?: unknown }>(req);
  const [creator] = await q<{ created_by: string }>("SELECT created_by FROM api_keys WHERE id = $1", [key.id]);
  const set = await createSet(key.student_id, creator.created_by, { ...b, id: undefined });
  await logActivity(creator.created_by, key.student_id, "practice_set_added_by_claude", set.id, { cards: set.cards.length });
  return { set: { id: set.id, title: set.title, cardCount: set.cards.length } };
});
