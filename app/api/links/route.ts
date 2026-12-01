import { handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { q } from "@/lib/server/db";

/** A parent/teacher links to a student using the student's code. */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (u.role !== "guardian") throw new HttpError(403, "Only parent/teacher accounts can add a student.");
  const { code } = await readJson<{ code?: string }>(req);
  const clean = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const rows = await q<{ id: string; name: string }>("SELECT id, name FROM users WHERE link_code = $1 AND role = 'student'", [clean]);
  if (!rows[0]) throw new HttpError(404, "No student found with that code. Check it on the student’s Settings page.");
  await q("INSERT INTO links (student_id, guardian_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [rows[0].id, u.id]);
  return { ok: true, student: rows[0] };
});

/** Either side can remove a link. */
export const DELETE = handler(async (req: Request) => {
  const u = await requireUser();
  const other = new URL(req.url).searchParams.get("id") ?? "";
  if (u.role === "guardian") await q("DELETE FROM links WHERE guardian_id = $1 AND student_id = $2", [u.id, other]);
  else await q("DELETE FROM links WHERE student_id = $1 AND guardian_id = $2", [u.id, other]);
  return { ok: true };
});
