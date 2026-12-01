import { assertStudentAccess, handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { cleanCards, getSetRow, logActivity } from "@/lib/server/data";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function load(id: string) {
  const u = await requireUser();
  const set = await getSetRow(id);
  if (!set) throw new HttpError(404, "Set not found");
  await assertStudentAccess(u, set.ownerId!);
  return { u, set };
}

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const { set } = await load((await ctx.params).id);
  return { set };
});

export const PUT = handler(async (req: Request, ctx: Ctx) => {
  const { u, set } = await load((await ctx.params).id);
  const b = await readJson<{ title?: string; description?: string; cards?: unknown }>(req);
  const title = (b.title ?? "").trim().slice(0, 200);
  if (!title) throw new HttpError(400, "Give the set a title.");
  await q("UPDATE card_sets SET title = $1, description = $2, cards = $3, updated_at = now() WHERE id = $4", [
    title, (b.description ?? "").trim().slice(0, 1000) || null, JSON.stringify(cleanCards(b.cards)), set.id,
  ]);
  await logActivity(u.id, set.ownerId!, "set_edited", set.id, { cards: Array.isArray(b.cards) ? b.cards.length : 0 });
  return { ok: true };
});

/** Hides the set but keeps it and its study history, so nothing is ever lost. */
export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const { u, set } = await load((await ctx.params).id);
  await q("UPDATE card_sets SET deleted_at = now() WHERE id = $1", [set.id]);
  await logActivity(u.id, set.ownerId!, "set_deleted", set.id, { title: set.title });
  return { ok: true };
});
