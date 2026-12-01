import "server-only";
import type { Card, CardSet, LinkedPerson, Session } from "../types";
import { HttpError, newId, type User } from "./auth";
import { q } from "./db";

type SetRow = { id: string; owner_id: string; title: string; description: string | null; cards: Card[]; created_at: Date; updated_at: Date };
type SessRow = { id: string; student_id: string; set_id: string; data: Session; started_at: Date; finished_at: Date | null };

export const toSet = (r: SetRow): CardSet => ({
  id: r.id,
  ownerId: r.owner_id,
  title: r.title,
  description: r.description ?? undefined,
  cards: r.cards,
  createdAt: new Date(r.created_at).getTime(),
  updatedAt: new Date(r.updated_at).getTime(),
});

export const toSession = (r: SessRow): Session => ({ ...r.data, id: r.id, studentId: r.student_id, setId: r.set_id });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Validates and cleans cards coming from a client or the API. */
export function cleanCards(input: unknown): Card[] {
  if (!Array.isArray(input)) throw new HttpError(400, "cards must be a list");
  if (input.length > 2000) throw new HttpError(400, "A set can have at most 2000 cards.");
  const cards = input
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      const category = str(o.category, 80);
      return {
        id: str(o.id, 40) || newId(),
        term: str(o.term, 2000),
        definition: str(o.definition, 4000),
        ...(category ? { category } : {}),
      };
    })
    .filter((c) => c.term && c.definition);
  if (!cards.length) throw new HttpError(400, "Add at least one card with a term and a definition.");
  return cards;
}

export async function linkedStudents(guardianId: string): Promise<LinkedPerson[]> {
  return q<LinkedPerson>(
    "SELECT u.id, u.name, u.email FROM links l JOIN users u ON u.id = l.student_id WHERE l.guardian_id = $1 ORDER BY u.name",
    [guardianId]
  );
}
export async function linkedGuardians(studentId: string): Promise<LinkedPerson[]> {
  return q<LinkedPerson>(
    "SELECT u.id, u.name, u.email FROM links l JOIN users u ON u.id = l.guardian_id WHERE l.student_id = $1 ORDER BY u.name",
    [studentId]
  );
}

/** Records anything a user does, so parents/teachers (and Claude) can see a full history. */
export async function logActivity(userId: string, studentId: string | null, type: string, setId?: string | null, detail: Record<string, unknown> = {}) {
  try {
    await q("INSERT INTO activity (user_id, student_id, type, set_id, detail) VALUES ($1,$2,$3,$4,$5)", [
      userId, studentId, type, setId ?? null, JSON.stringify(detail).slice(0, 4000),
    ]);
  } catch (e) {
    console.error("activity log failed", e);
  }
}

export type ActivityItem = { type: string; setId: string | null; setTitle: string | null; byName: string; detail: Record<string, unknown>; at: string };
export async function listActivity(studentId: string, opts: { since?: Date; limit?: number } = {}) {
  return q<ActivityItem>(
    `SELECT a.type, a.set_id AS "setId", s.title AS "setTitle", u.name AS "byName", a.detail, a.at
     FROM activity a JOIN users u ON u.id = a.user_id LEFT JOIN card_sets s ON s.id = a.set_id
     WHERE a.student_id = $1 AND a.at > $2 ORDER BY a.at DESC LIMIT $3`,
    [studentId, opts.since ?? new Date(0), Math.min(500, opts.limit ?? 100)]
  );
}

export type CoachNote = { id: string; setId: string | null; title: string; body: string; reviewedThrough: string | null; practiceSetId: string | null; createdAt: string };
export async function listNotes(studentId: string, limit = 20) {
  return q<CoachNote>(
    `SELECT id, set_id AS "setId", title, body, reviewed_through AS "reviewedThrough", practice_set_id AS "practiceSetId", created_at AS "createdAt"
     FROM coach_notes WHERE student_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [studentId, Math.min(100, limit)]
  );
}

export async function listSets(studentId: string) {
  const rows = await q<SetRow>("SELECT * FROM card_sets WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY updated_at DESC", [studentId]);
  return rows.map(toSet);
}

export async function getSetRow(id: string) {
  const rows = await q<SetRow>("SELECT * FROM card_sets WHERE id = $1", [id]);
  return rows[0] ? toSet(rows[0]) : null;
}

export async function createSet(ownerId: string, createdBy: string, body: { title?: unknown; description?: unknown; cards?: unknown; id?: unknown }) {
  const title = str(body.title, 200);
  if (!title) throw new HttpError(400, "Give the set a title.");
  const cards = cleanCards(body.cards);
  const id = str(body.id, 40) || newId();
  const rows = await q<SetRow>(
    `INSERT INTO card_sets (id, owner_id, created_by, title, description, cards) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO NOTHING RETURNING *`,
    [id, ownerId, createdBy, title, str(body.description, 1000) || null, JSON.stringify(cards)]
  );
  if (!rows[0]) throw new HttpError(409, "A set with that id already exists.");
  return toSet(rows[0]);
}

export async function listSessions(studentId: string, setId?: string, limit = 200) {
  const rows = setId
    ? await q<SessRow>("SELECT * FROM study_sessions WHERE student_id = $1 AND set_id = $2 ORDER BY started_at DESC LIMIT $3", [studentId, setId, limit])
    : await q<SessRow>("SELECT * FROM study_sessions WHERE student_id = $1 ORDER BY started_at DESC LIMIT $2", [studentId, limit]);
  return rows.map(toSession);
}

export async function getSessionRow(id: string) {
  const rows = await q<SessRow>("SELECT * FROM study_sessions WHERE id = $1", [id]);
  return rows[0] ? toSession(rows[0]) : null;
}

export async function upsertSession(student: User, s: Session) {
  if (student.role !== "student") throw new HttpError(403, "Only student accounts record study sessions.");
  if (!s || typeof s.id !== "string" || !Array.isArray(s.attempts)) throw new HttpError(400, "Invalid session");
  if (s.attempts.length > 5000) throw new HttpError(400, "Session too large");
  const set = await getSetRow(s.setId);
  if (!set || set.ownerId !== student.id) throw new HttpError(404, "Set not found");
  const existing = await q<{ student_id: string; finished_at: Date | null }>("SELECT student_id, finished_at FROM study_sessions WHERE id = $1", [s.id]);
  if (existing[0] && existing[0].student_id !== student.id) throw new HttpError(403, "Not your session");
  if (!existing[0]) await logActivity(student.id, student.id, s.mode === "learn" ? "learn_started" : "test_started", s.setId);
  if (s.finishedAt && !existing[0]?.finished_at) {
    const wrong = s.attempts.filter((a) => a.result === "wrong").length;
    await logActivity(student.id, student.id, "session_finished", s.setId, {
      sessionId: s.id, mode: s.mode ?? "study", answers: s.attempts.length, wrong, minutes: Math.round((s.finishedAt - s.startedAt) / 60000),
    });
  }
  const data: Session = { ...s, studentId: student.id, studentName: student.name };
  await q(
    `INSERT INTO study_sessions (id, student_id, set_id, data, started_at, finished_at) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, finished_at = EXCLUDED.finished_at`,
    [s.id, student.id, s.setId, JSON.stringify(data), new Date(s.startedAt), s.finishedAt ? new Date(s.finishedAt) : null]
  );
}
