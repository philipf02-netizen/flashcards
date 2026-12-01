import { grade, normalize } from "./grade.ts";
import type { Attempt, Card } from "./types";

export type Insight = {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  tip: string;
  examples: string[];
};

export type CardStat = {
  cardId: string;
  prompt: string;
  expected: string;
  category?: string;
  attempts: number;
  misses: number;
  firstTryCorrect: boolean;
  wrongAnswers: string[];
};

export type Analysis = {
  totalCards: number;
  totalAttempts: number;
  firstTryAccuracy: number; // 0-100
  overallAccuracy: number; // 0-100
  missedCards: number;
  spellingSlips: number;
  byCategory: { category: string; accuracy: number; attempts: number }[];
  cardStats: CardStat[];
  insights: Insight[];
};

type A = Attempt & { sessionId?: string };

const ok = (a: Attempt) => a.result !== "wrong";
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const q = (s: string, max = 40) => `“${s.length > max ? s.slice(0, max - 1) + "…" : s}”`;

export function analyze(attempts: A[], cards: Pick<Card, "id" | "term" | "definition">[] = []): Analysis {
  const total = attempts.length;
  const overallAccuracy = pct(attempts.filter(ok).length, total);

  // First try per (session, card)
  const firstSeen = new Map<string, A>();
  for (const a of attempts) {
    const k = `${a.sessionId ?? ""}:${a.cardId}`;
    if (!firstSeen.has(k)) firstSeen.set(k, a);
  }
  const firsts = [...firstSeen.values()];
  const firstTryAccuracy = pct(firsts.filter(ok).length, firsts.length);

  // Per-card stats
  const stats = new Map<string, CardStat>();
  for (const a of attempts) {
    let s = stats.get(a.cardId);
    if (!s) {
      s = {
        cardId: a.cardId, prompt: a.prompt, expected: a.expected, category: a.category,
        attempts: 0, misses: 0, firstTryCorrect: true, wrongAnswers: [],
      };
      stats.set(a.cardId, s);
    }
    s.attempts++;
    if (!ok(a)) {
      s.misses++;
      if (a.given.trim() && !s.wrongAnswers.includes(a.given.trim())) s.wrongAnswers.push(a.given.trim());
    }
  }
  for (const a of firsts) if (!ok(a)) stats.get(a.cardId)!.firstTryCorrect = false;
  const cardStats = [...stats.values()].sort((a, b) => b.misses - a.misses);

  // By category
  const catMap = new Map<string, { n: number; ok: number }>();
  for (const a of firsts) {
    if (!a.category) continue;
    const c = catMap.get(a.category) ?? { n: 0, ok: 0 };
    c.n++;
    if (ok(a)) c.ok++;
    catMap.set(a.category, c);
  }
  const byCategory = [...catMap.entries()]
    .map(([category, c]) => ({ category, accuracy: pct(c.ok, c.n), attempts: c.n }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const insights: Insight[] = [];
  const wrong = attempts.filter((a) => !ok(a));

  // 1. Weak categories
  for (const c of byCategory) {
    if (c.attempts >= 2 && c.accuracy < 75 && c.accuracy <= firstTryAccuracy - 10) {
      const missed = cardStats.filter((s) => s.category === c.category && !s.firstTryCorrect);
      insights.push({
        id: `cat-${c.category}`,
        severity: c.accuracy < 50 ? "high" : "medium",
        title: `Weak area: ${c.category}`,
        detail: `Only ${c.accuracy}% right on the first try in “${c.category}”, compared with ${firstTryAccuracy}% overall.`,
        tip: `Spend the next session on just the ${c.category} cards before mixing them back in.`,
        examples: missed.slice(0, 4).map((s) => `${q(s.prompt)} → ${q(s.expected)}`),
      });
    }
  }

  // 2. Mix-ups: the wrong answer is actually the answer to another card
  const pool = cards.length
    ? cards
    : cardStats.map((s) => ({ id: s.cardId, term: s.prompt, definition: s.expected }));
  const mixups: string[] = [];
  for (const a of wrong) {
    if (!a.given.trim()) continue;
    const own = pool.find((c) => c.id === a.cardId);
    const answerIsTerm = own ? own.term === a.expected && own.definition !== a.expected : false;
    for (const c of pool) {
      if (c.id === a.cardId) continue;
      const otherAnswer = answerIsTerm ? c.term : c.definition;
      const otherPrompt = answerIsTerm ? c.definition : c.term;
      if (normalize(otherAnswer) === normalize(a.expected)) continue;
      if (grade(a.given, otherAnswer).result !== "wrong") {
        mixups.push(`Answered ${q(a.given)} for ${q(a.prompt)} — that’s the answer to ${q(otherPrompt)}`);
        break;
      }
    }
  }
  if (mixups.length) {
    const uniq = [...new Set(mixups)];
    insights.push({
      id: "mixups",
      severity: uniq.length >= 3 ? "high" : "medium",
      title: "Mixing up similar cards",
      detail: `${uniq.length} wrong answer${uniq.length > 1 ? "s were" : " was"} the correct answer to a different card. The facts are being learned, but they’re attached to the wrong prompt.`,
      tip: "Study the confused pairs side by side and say out loud what makes them different.",
      examples: uniq.slice(0, 4),
    });
  }

  // 3. Spelling
  const spelling = attempts.filter((a) => a.kind === "spelling");
  const spellingSlips = spelling.length;
  if (spelling.length >= 2) {
    const wrongSpelling = spelling.filter((a) => a.result === "wrong").length;
    insights.push({
      id: "spelling",
      severity: wrongSpelling >= 2 ? "high" : "low",
      title: "Spelling is the main slip",
      detail: `${spelling.length} answer${spelling.length > 1 ? "s were" : " was"} nearly right but misspelled${wrongSpelling ? ` (${wrongSpelling} counted wrong)` : ""}. The student knows the answer — the spelling needs work.`,
      tip: "After a misspelling, type the correct word three times. Try Strict mode once spelling improves.",
      examples: [...new Map(spelling.map((a) => [a.cardId, `Wrote ${q(a.given)} for ${q(a.expected)}`])).values()].slice(0, 4),
    });
  }

  // 4. Numbers & dates
  const isNum = (a: Attempt) => /\d/.test(normalize(a.expected));
  const numFirst = firsts.filter(isNum);
  const textFirst = firsts.filter((a) => !isNum(a));
  if (numFirst.length >= 2 && textFirst.length >= 2) {
    const nAcc = pct(numFirst.filter(ok).length, numFirst.length);
    const tAcc = pct(textFirst.filter(ok).length, textFirst.length);
    if (nAcc <= tAcc - 20 && numFirst.filter((a) => !ok(a)).length >= 2) {
      insights.push({
        id: "numbers",
        severity: nAcc < 50 ? "high" : "medium",
        title: "Numbers and dates are harder",
        detail: `${nAcc}% right on answers with numbers or dates vs ${tAcc}% on word answers.`,
        tip: "Link each number to a story or pattern (e.g. a date to an event). Practice those cards in a separate short round.",
        examples: numFirst.filter((a) => !ok(a)).slice(0, 4).map((a) => `${q(a.prompt)}: wrote ${q(a.given || "(blank)")}, answer ${q(a.expected)}`),
      });
    }
  }

  // 5. Long / multi-part answers & partial answers
  const partial = wrong.filter((a) => a.kind === "partial");
  const isLong = (a: Attempt) => normalize(a.expected).split(" ").length >= 4;
  const longFirst = firsts.filter(isLong);
  const shortFirst = firsts.filter((a) => !isLong(a));
  const longAcc = pct(longFirst.filter(ok).length, longFirst.length);
  const shortAcc = pct(shortFirst.filter(ok).length, shortFirst.length);
  if (partial.length >= 2 || (longFirst.length >= 2 && shortFirst.length >= 2 && longAcc <= shortAcc - 25)) {
    insights.push({
      id: "long",
      severity: "medium",
      title: "Long answers come out incomplete",
      detail: partial.length
        ? `${partial.length} answer${partial.length > 1 ? "s were" : " was"} only part of the full answer.`
        : `${longAcc}% right on long answers vs ${shortAcc}% on short ones.`,
      tip: "Break long definitions into key words and learn them one piece at a time.",
      examples: (partial.length ? partial : longFirst.filter((a) => !ok(a)))
        .slice(0, 4)
        .map((a) => `Wrote ${q(a.given || "(blank)")} — full answer ${q(a.expected, 60)}`),
    });
  }

  // 6. Not attempting
  const blanks = wrong.filter((a) => a.kind === "blank");
  if (blanks.length >= 2) {
    insights.push({
      id: "blank",
      severity: blanks.length >= 4 ? "high" : "medium",
      title: "Skipping instead of trying",
      detail: `${blanks.length} answer${blanks.length > 1 ? "s were" : " was"} left blank or “I don’t know”.`,
      tip: "Encourage a best guess every time — trying to recall, even wrongly, helps memory more than skipping.",
      examples: [...new Set(blanks.map((a) => q(a.prompt)))].slice(0, 4),
    });
  }

  // 7. Typing vs speaking
  const typed = firsts.filter((a) => a.method === "typed");
  const spoken = firsts.filter((a) => a.method === "spoken");
  if (typed.length >= 3 && spoken.length >= 3) {
    const ta = pct(typed.filter(ok).length, typed.length);
    const sa = pct(spoken.filter(ok).length, spoken.length);
    if (Math.abs(ta - sa) >= 20) {
      const better = ta > sa ? "typing" : "speaking";
      insights.push({
        id: "method",
        severity: "low",
        title: `Does better when ${better}`,
        detail: `Typed: ${ta}% right. Spoken: ${sa}% right.`,
        tip:
          better === "typing"
            ? "Spoken answers may be misheard by the microphone — check the wrong spoken answers. If they look right, use “I was right”."
            : "Typing may be slowing things down or causing spelling misses.",
        examples: [],
      });
    }
  }

  // 8. Slow recall
  const okTimes = attempts.filter(ok).map((a) => a.ms).sort((a, b) => a - b);
  if (okTimes.length >= 6) {
    const median = okTimes[Math.floor(okTimes.length / 2)];
    const slow = attempts.filter((a) => ok(a) && a.ms > Math.max(median * 2.5, 12000));
    const slowCards = [...new Map(slow.map((a) => [a.cardId, a])).values()];
    if (slowCards.length >= 2) {
      insights.push({
        id: "slow",
        severity: "low",
        title: "Some answers are right but slow",
        detail: `${slowCards.length} cards were answered correctly but took much longer than usual — these aren’t solid yet.`,
        tip: "Review these again tomorrow; quick recall means it’s really learned.",
        examples: slowCards.slice(0, 4).map((a) => `${q(a.prompt)} (${Math.round(a.ms / 1000)}s)`),
      });
    }
  }

  // 9. Fatigue
  if (total >= 15) {
    const third = Math.floor(total / 3);
    const early = pct(attempts.slice(0, third).filter((a) => ok(a) && !a.retest).length, attempts.slice(0, third).filter((a) => !a.retest).length);
    const lateArr = attempts.slice(-third).filter((a) => !a.retest);
    const late = pct(lateArr.filter(ok).length, lateArr.length);
    if (lateArr.length >= 4 && late <= early - 25) {
      insights.push({
        id: "fatigue",
        severity: "low",
        title: "Accuracy dropped late in the session",
        detail: `${early}% right early on vs ${late}% near the end on new cards.`,
        tip: "Try shorter sessions (10–15 minutes) or a quick break halfway.",
        examples: [],
      });
    }
  }

  // 10. Hardest cards
  const stubborn = cardStats.filter((s) => s.misses >= 2);
  if (stubborn.length) {
    insights.push({
      id: "stubborn",
      severity: stubborn.length >= 3 ? "medium" : "low",
      title: "Hardest cards",
      detail: `${stubborn.length} card${stubborn.length > 1 ? "s were" : " was"} missed more than once.`,
      tip: "Make a memory hook (picture, rhyme or example) for each of these.",
      examples: stubborn.slice(0, 5).map((s) => `${q(s.prompt)} → ${q(s.expected)} (missed ${s.misses}×)`),
    });
  }

  const order = { high: 0, medium: 1, low: 2 };
  insights.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    totalCards: stats.size,
    totalAttempts: total,
    firstTryAccuracy,
    overallAccuracy,
    missedCards: cardStats.filter((s) => !s.firstTryCorrect).length,
    spellingSlips,
    byCategory,
    cardStats,
    insights,
  };
}
