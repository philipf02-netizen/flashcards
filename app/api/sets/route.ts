import { assertStudentAccess, handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { createSet, listSets, logActivity } from "@/lib/server/data";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const student = new URL(req.url).searchParams.get("student") || (u.role === "student" ? u.id : "");
  if (!student) throw new HttpError(400, "Choose a student.");
  await assertStudentAccess(u, student);
  return { sets: await listSets(student) };
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await readJson<{ studentId?: string; title?: unknown; description?: unknown; cards?: unknown }>(req);
  const owner = b.studentId || (u.role === "student" ? u.id : "");
  if (!owner) throw new HttpError(400, "Choose which student this set is for.");
  await assertStudentAccess(u, owner);
  const set = await createSet(owner, u.id, b);
  await logActivity(u.id, owner, "set_created", set.id, { cards: set.cards.length });
  return { set };
});
