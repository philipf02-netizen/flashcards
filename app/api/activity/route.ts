import { assertStudentAccess, handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { getSetRow, listActivity, logActivity } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Events the browser reports (things the server can't see on its own). */
const CLIENT_EVENTS = new Set(["flashcards_viewed", "report_shared", "report_emailed", "report_link_copied", "settings_saved", "session_quit"]);

export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const student = new URL(req.url).searchParams.get("student") || (u.role === "student" ? u.id : "");
  if (!student) throw new HttpError(400, "Choose a student.");
  await assertStudentAccess(u, student);
  return { activity: await listActivity(student, { limit: 100 }) };
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await readJson<{ type?: string; setId?: string; detail?: Record<string, unknown> }>(req);
  if (!b.type || !CLIENT_EVENTS.has(b.type)) throw new HttpError(400, "Unknown event");
  let student: string | null = u.role === "student" ? u.id : null;
  if (b.setId) {
    const set = await getSetRow(b.setId);
    if (!set) throw new HttpError(404, "Set not found");
    await assertStudentAccess(u, set.ownerId!);
    student = set.ownerId!;
  }
  const detail = b.detail && typeof b.detail === "object" ? b.detail : {};
  await logActivity(u.id, student, b.type, b.setId ?? null, detail);
  return { ok: true };
});
