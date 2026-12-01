import { handler, HttpError, readJson, startSession, verifyPassword } from "@/lib/server/auth";
import { q } from "@/lib/server/db";

export const POST = handler(async (req: Request) => {
  const b = await readJson<{ email?: string; password?: string }>(req);
  const email = (b.email ?? "").trim().toLowerCase();
  const rows = await q<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  if (!rows[0] || !(await verifyPassword(b.password ?? "", rows[0].password_hash))) {
    throw new HttpError(401, "Wrong email or password.");
  }
  await startSession(rows[0].id);
  return { ok: true };
});
