import { apiKeyAuth, handler } from "@/lib/server/auth";
import { listActivity } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Everything the student (and their parents/teachers) did, newest first. ?since=<ISO>&limit=100 */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  const sp = new URL(req.url).searchParams;
  const since = sp.get("since") ? new Date(sp.get("since")!) : undefined;
  return { activity: await listActivity(key.student_id, { since: since && !isNaN(since.getTime()) ? since : undefined, limit: Number(sp.get("limit")) || 100 }) };
});
