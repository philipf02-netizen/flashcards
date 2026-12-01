import { apiKeyAuth, handler, HttpError, newId, readJson } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { getSetRow, listNotes, logActivity } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** GET: Claude's earlier coach notes (newest first). The newest note's reviewedThrough says which sessions were already reviewed. */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  const limit = Number(new URL(req.url).searchParams.get("limit")) || 10;
  return { notes: await listNotes(key.student_id, limit) };
});

/**
 * POST: save a coach note shown to the student and their parents/teachers.
 * {title, body, setId?, reviewedThrough? (ISO time of the newest session reviewed), practiceSetId?}
 */
export const POST = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  if (!key.can_write) throw new HttpError(403, "This key is read-only.");
  const b = await readJson<{ title?: string; body?: string; setId?: string; reviewedThrough?: string; practiceSetId?: string }>(req);
  const title = (b.title ?? "").trim().slice(0, 200);
  const body = (b.body ?? "").trim().slice(0, 8000);
  if (!title || !body) throw new HttpError(400, "title and body are required");
  for (const sid of [b.setId, b.practiceSetId]) {
    if (!sid) continue;
    const s = await getSetRow(sid);
    if (!s || s.ownerId !== key.student_id) throw new HttpError(400, `Unknown set ${sid}`);
  }
  const reviewed = b.reviewedThrough ? new Date(b.reviewedThrough) : null;
  if (reviewed && isNaN(reviewed.getTime())) throw new HttpError(400, "reviewedThrough must be an ISO date");
  const id = newId();
  await q(
    "INSERT INTO coach_notes (id, student_id, set_id, title, body, reviewed_through, practice_set_id) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [id, key.student_id, b.setId ?? null, title, body, reviewed, b.practiceSetId ?? null]
  );
  const [creator] = await q<{ created_by: string }>("SELECT created_by FROM api_keys WHERE id = $1", [key.id]);
  await logActivity(creator.created_by, key.student_id, "coach_note_added", b.setId ?? null, { title });
  return { id };
});
