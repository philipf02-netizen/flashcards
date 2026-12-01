import { assertStudentAccess, handler, HttpError, requireUser } from "@/lib/server/auth";
import { getSessionRow, getSetRow } from "@/lib/server/data";

export const dynamic = "force-dynamic";

export const GET = handler(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const s = await getSessionRow((await ctx.params).id);
  if (!s) throw new HttpError(404, "Session not found");
  await assertStudentAccess(u, s.studentId!);
  const set = await getSetRow(s.setId);
  return { session: s, cards: set?.cards ?? [] };
});
