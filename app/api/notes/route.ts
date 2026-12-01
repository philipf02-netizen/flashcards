import { assertStudentAccess, handler, HttpError, requireUser } from "@/lib/server/auth";
import { listNotes } from "@/lib/server/data";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const student = new URL(req.url).searchParams.get("student") || (u.role === "student" ? u.id : "");
  if (!student) throw new HttpError(400, "Choose a student.");
  await assertStudentAccess(u, student);
  return { notes: await listNotes(student, 20) };
});
