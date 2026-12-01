import "server-only";
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { dbConfigured, q } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "fc_session";
const SESSION_DAYS = 60;

export type User = { id: string; email: string; name: string; role: "student" | "guardian"; link_code: string | null; prefs: Record<string, unknown> };

export const newId = () => randomBytes(9).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, saltB64, keyB64] = stored.split("$");
  if (!saltB64 || !keyB64) return false;
  const key = await scrypt(pw, Buffer.from(saltB64, "base64"), 64);
  const want = Buffer.from(keyB64, "base64");
  return want.length === key.length && timingSafeEqual(want, key);
}

/** Short code a student shares so a parent/teacher can link to them. Avoids look-alike characters. */
export function makeLinkCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await q("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1,$2,$3)", [sha256(token), userId, expires]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("DELETE FROM auth_sessions WHERE token_hash = $1", [sha256(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  if (!dbConfigured) return null;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const rows = await q<User>(
    `SELECT u.id, u.email, u.name, u.role, u.link_code, u.prefs FROM auth_sessions s
     JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  );
  return rows[0] ?? null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(): Promise<User> {
  if (!dbConfigured) throw new HttpError(503, "The database isn’t connected yet.");
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Please log in.");
  return u;
}

/** Students can see themselves; parents/teachers can see students linked to them. */
export async function canAccessStudent(user: User, studentId: string) {
  if (user.role === "student") return user.id === studentId;
  const r = await q("SELECT 1 FROM links WHERE guardian_id = $1 AND student_id = $2", [user.id, studentId]);
  return r.length > 0;
}

export async function assertStudentAccess(user: User, studentId: string) {
  if (!(await canAccessStudent(user, studentId))) throw new HttpError(403, "You don’t have access to this student.");
}

/** Wraps a route handler with JSON error handling. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "Something went wrong on the server." }, { status: 500 });
    }
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Bad request");
  }
}

/** Auth for the Claude/integration API: `Authorization: Bearer fck_...` */
export async function apiKeyAuth(req: Request) {
  if (!dbConfigured) throw new HttpError(503, "The database isn’t connected yet.");
  const h = req.headers.get("authorization") ?? "";
  const key = h.replace(/^Bearer\s+/i, "").trim();
  if (!key.startsWith("fck_")) throw new HttpError(401, "Missing or invalid API key.");
  const rows = await q<{ id: string; student_id: string; can_write: boolean }>(
    "UPDATE api_keys SET last_used_at = now() WHERE key_hash = $1 RETURNING id, student_id, can_write",
    [sha256(key)]
  );
  if (!rows[0]) throw new HttpError(401, "Missing or invalid API key.");
  return rows[0];
}
