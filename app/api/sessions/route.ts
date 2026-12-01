import { assertStudentAccess, handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { listSessions, upsertSession } from "@/lib/server/data";
import type { Session } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const sp = new URL(req.url).searchParams;
  const student = sp.get("student") || (u.role === "student" ? u.id : "");
  if (!student) throw new HttpError(400, "Choose a student.");
  await assertStudentAccess(u, student);
  return { sessions: await listSessions(student, sp.get("set") || undefined) };
});

export const PUT = handler(async (req: Request) => {
  const u = await requireUser();
  const { session } = await readJson<{ session: Session }>(req);
  await upsertSession(u, session);
  return { ok: true };
});
