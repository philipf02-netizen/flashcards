import { currentUser, handler, readJson, requireUser } from "@/lib/server/auth";
import { dbConfigured, q } from "@/lib/server/db";
import { linkedGuardians, linkedStudents } from "@/lib/server/data";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  if (!dbConfigured) return { dbConfigured: false, user: null };
  const u = await currentUser();
  if (!u) return { dbConfigured: true, user: null };
  return {
    dbConfigured: true,
    user: { id: u.id, email: u.email, name: u.name, role: u.role, linkCode: u.link_code },
    prefs: u.prefs,
    students: u.role === "guardian" ? await linkedStudents(u.id) : [],
    guardians: u.role === "student" ? await linkedGuardians(u.id) : [],
  };
});

export const PATCH = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await readJson<{ name?: string; prefs?: Record<string, unknown> }>(req);
  if (typeof b.name === "string" && b.name.trim()) await q("UPDATE users SET name = $1 WHERE id = $2", [b.name.trim().slice(0, 80), u.id]);
  if (b.prefs && typeof b.prefs === "object") {
    const json = JSON.stringify(b.prefs);
    if (json.length > 20000) return { error: "Settings too large" };
    await q("UPDATE users SET prefs = $1 WHERE id = $2", [json, u.id]);
  }
  return { ok: true };
});
