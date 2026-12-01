import { apiKeyAuth, handler } from "@/lib/server/auth";
import { listSessions } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Raw study sessions with every answer. ?set=<id>&limit=20 */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));
  return { sessions: await listSessions(key.student_id, sp.get("set") || undefined, limit) };
});
