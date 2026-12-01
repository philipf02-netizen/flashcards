import { handler, HttpError, readJson, requireUser } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { cleanCards, getSetRow, upsertSession } from "@/lib/server/data";
import type { CardSet, Session } from "@/lib/types";

/** Moves sets and history saved in a browser (before accounts existed) into the student's account. */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (u.role !== "student") throw new HttpError(403, "Sign in as the student to import their sets.");
  const { sets = [], sessions = [] } = await readJson<{ sets?: CardSet[]; sessions?: Session[] }>(req);
  let setCount = 0, sessionCount = 0;
  for (const s of sets.slice(0, 200)) {
    const existing = await getSetRow(String(s.id));
    if (existing) continue;
    try {
      await q("INSERT INTO card_sets (id, owner_id, created_by, title, description, cards) VALUES ($1,$2,$2,$3,$4,$5)", [
        String(s.id).slice(0, 40), u.id, String(s.title || "Untitled").slice(0, 200), s.description ?? null, JSON.stringify(cleanCards(s.cards)),
      ]);
      setCount++;
    } catch { /* skip bad sets */ }
  }
  for (const s of sessions.slice(0, 500)) {
    try {
      await upsertSession(u, s);
      sessionCount++;
    } catch { /* skip sessions for sets that weren't imported */ }
  }
  return { sets: setCount, sessions: sessionCount };
});
