import { randomBytes } from "node:crypto";
import { assertStudentAccess, handler, HttpError, newId, readJson, requireUser, sha256 } from "@/lib/server/auth";
import { q } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** API keys let Claude (or another tool) read a student's progress and, optionally, add practice sets. */
export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const student = new URL(req.url).searchParams.get("student") || u.id;
  await assertStudentAccess(u, student);
  const keys = await q(
    "SELECT id, label, can_write AS \"canWrite\", created_at AS \"createdAt\", last_used_at AS \"lastUsedAt\" FROM api_keys WHERE student_id = $1 ORDER BY created_at DESC",
    [student]
  );
  return { keys };
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await readJson<{ studentId?: string; label?: string; canWrite?: boolean }>(req);
  const student = b.studentId || (u.role === "student" ? u.id : "");
  if (!student) throw new HttpError(400, "Choose a student.");
  await assertStudentAccess(u, student);
  const count = await q("SELECT 1 FROM api_keys WHERE student_id = $1", [student]);
  if (count.length >= 10) throw new HttpError(400, "Too many keys — delete an old one first.");
  const key = "fck_" + randomBytes(24).toString("base64url");
  await q("INSERT INTO api_keys (id, key_hash, student_id, created_by, label, can_write) VALUES ($1,$2,$3,$4,$5,$6)", [
    newId(), sha256(key), student, u.id, (b.label ?? "Claude").trim().slice(0, 60) || "Claude", !!b.canWrite,
  ]);
  return { key };
});

export const DELETE = handler(async (req: Request) => {
  const u = await requireUser();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const rows = await q<{ student_id: string }>("SELECT student_id FROM api_keys WHERE id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "Key not found");
  await assertStudentAccess(u, rows[0].student_id);
  await q("DELETE FROM api_keys WHERE id = $1", [id]);
  return { ok: true };
});
