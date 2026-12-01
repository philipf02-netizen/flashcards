import { analyze } from "@/lib/analyze";
import { apiKeyAuth, handler } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { listSessions, listSets } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/**
 * Progress summary for one student, built for an AI tutor (Claude) or a teacher's tools.
 * GET /api/v1/summary            all sets
 * GET /api/v1/summary?set=<id>   one set
 * GET /api/v1/summary?days=30    only sessions from the last N days
 */
export const GET = handler(async (req: Request) => {
  const key = await apiKeyAuth(req);
  const sp = new URL(req.url).searchParams;
  const days = Math.min(365, Math.max(1, Number(sp.get("days")) || 90));
  const since = Date.now() - days * 864e5;
  const [student] = await q<{ name: string }>("SELECT name FROM users WHERE id = $1", [key.student_id]);
  const sets = (await listSets(key.student_id)).filter((s) => !sp.get("set") || s.id === sp.get("set"));
  const sessions = (await listSessions(key.student_id, undefined, 1000)).filter((s) => s.startedAt >= since);

  const perSet = sets.map((set) => {
    const ss = sessions.filter((s) => s.setId === set.id);
    const attempts = [...ss].reverse().flatMap((s) => s.attempts.map((a) => ({ ...a, sessionId: s.id })));
    const a = analyze(attempts, set.cards);
    const studiedIds = new Set(attempts.map((x) => x.cardId));
    return {
      setId: set.id,
      title: set.title,
      cardCount: set.cards.length,
      sessions: ss.length,
      lastStudied: ss[0] ? new Date(ss[0].startedAt).toISOString() : null,
      firstTryAccuracyBySession: ss.slice(0, 10).reverse().map((s) => ({
        date: new Date(s.startedAt).toISOString().slice(0, 10),
        mode: s.mode ?? "study",
        firstTryAccuracy: analyze(s.attempts, set.cards).firstTryAccuracy,
      })),
      firstTryAccuracy: a.firstTryAccuracy,
      byTopic: a.byCategory,
      insights: a.insights.map(({ id, severity, title, detail, tip, examples }) => ({ id, severity, title, detail, tip, examples })),
      weakCards: a.cardStats
        .filter((c) => c.misses > 0)
        .slice(0, 30)
        .map((c) => {
          const card = set.cards.find((x) => x.id === c.cardId);
          return {
            cardId: c.cardId,
            term: card?.term ?? c.prompt,
            definition: card?.definition ?? c.expected,
            topic: card?.category,
            misses: c.misses,
            attempts: c.attempts,
            wrongAnswers: c.wrongAnswers.slice(0, 5),
          };
        }),
      neverStudied: set.cards.filter((c) => !studiedIds.has(c.id)).length,
    };
  });

  const all = [...sessions].reverse().flatMap((s) => s.attempts.map((a) => ({ ...a, sessionId: s.id })));
  const overall = analyze(all, sets.flatMap((s) => s.cards));

  return {
    student: student?.name ?? "Student",
    periodDays: days,
    generatedAt: new Date().toISOString(),
    totals: { sets: sets.length, sessions: sessions.length, answers: all.length, firstTryAccuracy: overall.firstTryAccuracy },
    overallInsights: overall.insights.map(({ id, severity, title, detail, tip }) => ({ id, severity, title, detail, tip })),
    sets: perSet,
    howToAddPractice: "POST /api/v1/sets with {title, description, cards:[{term, definition, category}]} (needs a key with write access).",
  };
});
