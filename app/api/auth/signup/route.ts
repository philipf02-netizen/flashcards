import { handler, hashPassword, HttpError, makeLinkCode, newId, readJson, startSession } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { logActivity } from "@/lib/server/data";

export const POST = handler(async (req: Request) => {
  const b = await readJson<{ name?: string; email?: string; password?: string; role?: string }>(req);
  const name = (b.name ?? "").trim().slice(0, 80);
  const email = (b.email ?? "").trim().toLowerCase().slice(0, 200);
  const password = b.password ?? "";
  const role = b.role === "guardian" ? "guardian" : "student";
  if (!name) throw new HttpError(400, "Enter a name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters.");
  const exists = await q("SELECT 1 FROM users WHERE email = $1", [email]);
  if (exists.length) throw new HttpError(409, "An account with that email already exists. Try logging in.");
  const id = newId();
  await q("INSERT INTO users (id, email, name, role, password_hash, link_code) VALUES ($1,$2,$3,$4,$5,$6)", [
    id, email, name, role, await hashPassword(password), role === "student" ? makeLinkCode() : null,
  ]);
  await startSession(id);
  await logActivity(id, role === "student" ? id : null, "signup");
  return { ok: true };
});
