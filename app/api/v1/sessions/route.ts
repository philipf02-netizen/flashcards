import { apiKeyAuth, handler } from "@/lib/server/auth";
import { listSessions } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Raw study sessions with every answer. ?set=<id>&limit=20&since=<ISO> (since = started or finished after) */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));
  const since = sp.get("since") ? new Date(sp.get("since")!).getTime() : 0;
  const sessions = (await listSessions(key.student_id, sp.get("set") || undefined, since ? 500 : limit))
    .filter((s) => !since || s.startedAt > since || (s.finishedAt ?? 0) > since || (s.attempts.at(-1)?.at ?? 0) > since)
    .slice(0, limit);
  return { sessions };
});
