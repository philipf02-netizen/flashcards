import { assertStudentAccess, handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { cleanCards, getSetRow } from "@/lib/server/data";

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
  const { set } = await load((await ctx.params).id);
  const b = await readJson<{ title?: string; description?: string; cards?: unknown }>(req);
  const title = (b.title ?? "").trim().slice(0, 200);
  if (!title) throw new HttpError(400, "Give the set a title.");
  await q("UPDATE card_sets SET title = $1, description = $2, cards = $3, updated_at = now() WHERE id = $4", [
    title, (b.description ?? "").trim().slice(0, 1000) || null, JSON.stringify(cleanCards(b.cards)), set.id,
  ]);
  return { ok: true };
});

export const DELETE = handler(async (_req: Request, ctx: Ctx) => {
  const { set } = await load((await ctx.params).id);
  await q("DELETE FROM study_sessions WHERE set_id = $1", [set.id]);
  await q("DELETE FROM card_sets WHERE id = $1", [set.id]);
  return { ok: true };
});
