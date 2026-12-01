"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { AnswerBox, ChoiceBox, Feedback } from "@/components/AnswerParts";
import { useMe } from "@/components/MeProvider";
import SessionDone from "@/components/SessionDone";
import { DirectionPicker, missedCardIds, RequiredPicker, useSetWithHistory } from "@/components/StudySetup";
import { saveSession } from "@/lib/api";
import { distractors, gradeBest, matchSpokenOption, pickDir, shuffle, sides, type Dir } from "@/lib/engine";
import type { Grade } from "@/lib/grade";
import { uid } from "@/lib/prefs";
import type { AnswerMethod, Attempt, Card, Direction, Session } from "@/lib/types";
import { speak } from "@/lib/useSpeech";

/**
 * Learn mode: cards are learned in small rounds.
 *  new card → multiple choice → written (typed or spoken) → mastered.
 * A card that is missed must then be written correctly `required` times in a row (one per round).
 */
type Stage = "mc" | "written" | "done";
type LProg = { stage: Stage; missed: boolean; streak: number; seen: boolean };
type Question = { cardId: string; dir: Dir; format: "mc" | "written"; options: string[] };
type Run = {
  order: string[];
  round: string[];
  idx: number;
  roundNo: number;
  prog: Record<string, LProg>;
  session: Session;
  q: Question | null;
  roundResults: boolean[];
};
type Phase = "setup" | "question" | "feedback" | "roundEnd" | "done";

const fresh = (mcFirst: boolean): LProg => ({ stage: mcFirst ? "mc" : "written", missed: false, streak: 0, seen: false });

function LearnInner() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const { me, profile } = useMe();
  const { set, sessions } = useSetWithHistory(id);
  const [direction, setDirection] = useState<Direction>("definition");
  const [required, setRequired] = useState(profile.requiredCorrect);
  const [roundSize, setRoundSize] = useState(7);
  const [mcFirst, setMcFirst] = useState(true);
  const [onlyMissed, setOnlyMissed] = useState(search.get("only") === "missed");
  const [phase, setPhase] = useState<Phase>("setup");
  const [run, setRun] = useState<Run | null>(null);
  const [last, setLast] = useState<{ attempt: Attempt; grade: Grade; prev: Run } | null>(null);
  const [shownAt, setShownAt] = useState(0);
  const [saveError, setSaveError] = useState("");
  const isStudent = me?.user?.role === "student" && me.user.id === set?.ownerId;

  useEffect(() => setRequired(profile.requiredCorrect), [profile.requiredCorrect]);
  const byId = useMemo(() => new Map((set?.cards ?? []).map((c) => [c.id, c])), [set]);
  const missedIds = useMemo(() => missedCardIds(sessions), [sessions]);

  const card: Card | undefined = run?.q ? byId.get(run.q.cardId) : undefined;
  const qa = card && run?.q ? sides(card, run.q.dir) : null;

  useEffect(() => {
    if (phase === "question" && profile.readAloud && qa) speak(qa.prompt, profile.speechLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, run?.q]);

  const persist = useCallback(
    (s: Session) => {
      if (!isStudent) return;
      saveSession(s).then(() => setSaveError("")).catch((e) => setSaveError(e.message));
    },
    [isStudent]
  );

  if (set === undefined) return <main className="wrap muted">Loading…</main>;
  if (set === null) return <main className="wrap">Set not found. <Link href="/">Back</Link></main>;

  function makeQuestion(cardId: string, prog: LProg): Question {
    const c = byId.get(cardId)!;
    const dir = pickDir(direction);
    if (prog.stage === "mc") {
      const wrong = distractors(c, set!.cards, dir, 3);
      if (wrong.length >= 1) return { cardId, dir, format: "mc", options: shuffle([sides(c, dir).answer, ...wrong]) };
    }
    return { cardId, dir, format: "written", options: [] };
  }

  /** Starts the next round, or finishes if every card is mastered. */
  function nextRound(r: Run): Run | null {
    const remaining = r.order.filter((cid) => r.prog[cid].stage !== "done");
    if (!remaining.length) return null;
    // Cards already in progress first (so missed cards keep coming back), then new ones.
    const inProgress = remaining.filter((cid) => r.prog[cid].seen);
    const unseen = remaining.filter((cid) => !r.prog[cid].seen);
    let round = [...inProgress, ...unseen].slice(0, roundSize);
    round = shuffle(round);
    // Avoid asking the same card twice in a row across rounds when possible.
    const lastAsked = r.session.attempts.at(-1)?.cardId;
    if (round.length > 1 && round[0] === lastAsked) round.push(round.shift()!);
    return { ...r, round, idx: 0, roundNo: r.roundNo + 1, roundResults: [], q: makeQuestion(round[0], r.prog[round[0]]) };
  }

  function start() {
    const pool = onlyMissed ? set!.cards.filter((c) => missedIds.has(c.id)) : set!.cards;
    if (!pool.length) return;
    const order = shuffle(pool.map((c) => c.id));
    const session: Session = {
      id: uid(),
      setId: set!.id,
      setTitle: set!.title + (onlyMissed ? " (missed cards)" : ""),
      studentName: me?.user?.name ?? "",
      mode: "learn",
      answerWith: direction,
      requiredCorrect: required,
      cardCount: order.length,
      startedAt: Date.now(),
      attempts: [],
    };
    const prog = Object.fromEntries(order.map((cid) => [cid, fresh(mcFirst)]));
    const r = nextRound({ order, round: [], idx: 0, roundNo: 0, prog, session, q: null, roundResults: [] });
    setRun(r);
    setShownAt(Date.now());
    setPhase("question");
  }

  function applyAnswer(r: Run, cardId: string, format: "mc" | "written", correct: boolean): Run {
    const p = { ...r.prog[cardId], seen: true };
    if (correct) {
      if (format === "mc") p.stage = "written";
      else if (!p.missed) p.stage = "done";
      else if (++p.streak >= required) p.stage = "done";
    } else {
      p.missed = true;
      p.streak = 0;
    }
    return { ...r, prog: { ...r.prog, [cardId]: p }, roundResults: [...r.roundResults, correct] };
  }

  function record(attempt: Attempt, grade: Grade) {
    if (!run || !run.q) return;
    const withAttempt = { ...run, session: { ...run.session, attempts: [...run.session.attempts, attempt] } };
    const next = applyAnswer(withAttempt, run.q.cardId, run.q.format, attempt.result !== "wrong");
    setRun(next);
    persist(next.session);
    setLast({ attempt, grade, prev: withAttempt });
    setPhase("feedback");
  }

  const base = (given: string, method: AnswerMethod, format: "mc" | "written") => ({
    cardId: card!.id,
    format,
    prompt: qa!.prompt,
    expected: qa!.answer,
    given,
    method,
    retest: run!.prog[card!.id].missed,
    ms: Date.now() - shownAt,
    category: card!.category,
    at: Date.now(),
  });

  function submitWritten(given: string, method: AnswerMethod, alternatives?: string[]) {
    if (!qa || phase !== "question") return;
    const best = gradeBest(given, alternatives, qa.answer, profile.strictness === "strict");
    record(
      { ...base(best.given, method, "written"), result: best.g.result, kind: best.g.kind, similarity: Math.round(best.g.similarity * 100) / 100 },
      best.g
    );
  }

  function pick(index: number, method: AnswerMethod, heard?: string) {
    if (!qa || !run?.q || phase !== "question") return;
    const chosen = index >= 0 ? run.q.options[index] : heard ?? "";
    const correct = index >= 0 && chosen === qa.answer;
    const g: Grade = { result: correct ? "correct" : "wrong", kind: correct ? "exact" : chosen ? "other" : "blank", similarity: correct ? 1 : 0 };
    record({ ...base(chosen, method, "mc"), result: g.result, kind: g.kind, similarity: g.similarity }, g);
  }

  function override() {
    if (!last || !run?.q) return;
    const attempts = [...last.prev.session.attempts];
    const fixed: Attempt = { ...last.attempt, result: "correct", overridden: true, kind: "other" };
    attempts[attempts.length - 1] = fixed;
    const next = applyAnswer({ ...last.prev, session: { ...last.prev.session, attempts } }, run.q.cardId, run.q.format, true);
    setRun(next);
    persist(next.session);
    setLast({ ...last, attempt: fixed, grade: { result: "correct", kind: "other", similarity: 1 } });
  }

  function advance() {
    if (!run) return;
    const idx = run.idx + 1;
    if (idx < run.round.length) {
      const cid = run.round[idx];
      setRun({ ...run, idx, q: makeQuestion(cid, run.prog[cid]) });
      setShownAt(Date.now());
      setPhase("question");
      return;
    }
    const allDone = run.order.every((cid) => run.prog[cid].stage === "done");
    if (allDone) return finish(run);
    setPhase("roundEnd");
  }

  function continueRound() {
    if (!run) return;
    const r = nextRound(run);
    if (!r) return finish(run);
    setRun(r);
    setShownAt(Date.now());
    setPhase("question");
  }

  function finish(r: Run) {
    const session = { ...r.session, finishedAt: Date.now() };
    persist(session);
    setRun({ ...r, session, q: null });
    setPhase("done");
  }

  // ---------- setup ----------
  if (phase === "setup") {
    const missedCount = set.cards.filter((c) => missedIds.has(c.id)).length;
    return (
      <main className="wrap narrow stack">
        <Link href={`/sets/${set.id}`} className="small">← {set.title}</Link>
        <h1>Learn: {set.title}</h1>
        <p className="muted" style={{ margin: 0 }}>
          Work through the set in small rounds. Each card starts as multiple choice, then you write it (type or say).
          Missed cards keep coming back until you get them right {required}× in a row.
        </p>
        <div className="panel stack">
          <DirectionPicker value={direction} onChange={setDirection} />
          <RequiredPicker value={required} onChange={setRequired} />
          <label className="field">
            <span>Cards per round</span>
            <select value={roundSize} onChange={(e) => setRoundSize(Number(e.target.value))}>
              {[5, 7, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={mcFirst} onChange={(e) => setMcFirst(e.target.checked)} />
            Start new cards as multiple choice
          </label>
          {missedCount > 0 && (
            <label className="check">
              <input type="checkbox" checked={onlyMissed} onChange={(e) => setOnlyMissed(e.target.checked)} />
              Only the {missedCount} cards I’ve missed before
            </label>
          )}
          {!isStudent && <div className="notice info small">You’re trying this as a parent/teacher — results won’t be saved.</div>}
          <button className="btn primary big" onClick={start}>Start learning</button>
        </div>
      </main>
    );
  }

  if (phase === "done" && run) {
    const allDone = run.order.every((cid) => run.prog[cid].stage === "done");
    return <SessionDone session={run.session} cards={set.cards} allMastered={allDone} saveError={saveError} onAgain={() => setPhase("setup")} />;
  }
  if (!run) return null;

  const total = run.order.length;
  const mastered = run.order.filter((cid) => run.prog[cid].stage === "done").length;
  const learning = run.order.filter((cid) => run.prog[cid].seen && run.prog[cid].stage !== "done").length;
  const bar = (
    <div className="stack" style={{ gap: 4 }}>
      <div className="stage-bar" aria-label={`${mastered} mastered, ${learning} learning, ${total - mastered - learning} new`}>
        <div style={{ width: `${(mastered / total) * 100}%`, background: "var(--good)" }} />
        <div style={{ width: `${(learning / total) * 100}%`, background: "var(--warn)" }} />
      </div>
      <div className="row small muted" style={{ gap: 16 }}>
        <span><span className="tag good">{mastered}</span> mastered</span>
        <span><span className="tag warn">{learning}</span> learning</span>
        <span><span className="tag">{total - mastered - learning}</span> new</span>
      </div>
    </div>
  );

  // ---------- between rounds ----------
  if (phase === "roundEnd") {
    const right = run.roundResults.filter(Boolean).length;
    const roundCards = run.round.map((cid) => byId.get(cid)!);
    return (
      <main className="wrap narrow stack">
        <div className="panel stack">
          <h2>Round {run.roundNo} done — {right}/{run.roundResults.length} right</h2>
          {bar}
          <table className="cards small">
            <tbody>
              {roundCards.map((c) => {
                const p = run.prog[c.id];
                return (
                  <tr key={c.id}>
                    <td>{c.term}</td>
                    <td>
                      {p.stage === "done" ? (
                        <span className="tag good">Mastered</span>
                      ) : p.missed ? (
                        <span className="tag warn">Retest {p.streak}/{required}</span>
                      ) : (
                        <span className="tag">Next: write it</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="row between">
            <button className="btn" onClick={() => finish(run)}>Stop here</button>
            <button className="btn primary" autoFocus onClick={continueRound}>Next round →</button>
          </div>
        </div>
      </main>
    );
  }

  // ---------- question / feedback ----------
  if (!run.q || !card || !qa) return null;
  const p = run.prog[card.id];
  const note =
    phase === "feedback" && last
      ? p.stage === "done"
        ? "⭐ Mastered!"
        : last.attempt.result === "wrong"
          ? `This card will come back. Get it right ${required}× in a row to master it.`
          : run.q.format === "mc" && !p.missed
            ? "Next time you’ll write this one."
            : p.missed
              ? `${required - p.streak} more correct in a row to master it.`
              : undefined
      : undefined;

  return (
    <main className="wrap narrow stack">
      <div className="row between small">
        <Link href={`/sets/${set.id}`}>✕ Exit</Link>
        <span className="muted">Round {run.roundNo} · question {run.idx + 1} of {run.round.length}</span>
        <button className="btn sm" onClick={() => finish(run)}>End & see results</button>
      </div>
      {bar}
      <div className="panel stack">
        <div className="row between">
          <span className="small muted">
            {run.q.format === "mc" ? "Choose the " : "Write the "}
            {run.q.dir === "definition" ? "definition" : "term"}
          </span>
          <div className="row">
            {phase === "question" && p.missed && <span className="tag warn">Retest · {p.streak}/{required}</span>}
            {card.category && <span className="tag">{card.category}</span>}
            <button className="btn sm" onClick={() => speak(qa.prompt, profile.speechLang)} aria-label="Read aloud">🔊</button>
          </div>
        </div>
        <div className="prompt">{qa.prompt}</div>
        {phase === "question" &&
          (run.q.format === "mc" ? (
            <ChoiceBox
              key={run.session.attempts.length}
              options={run.q.options}
              lang={profile.speechLang}
              onPick={pick}
              matchSpoken={(alts) => matchSpokenOption(alts, run.q!.options)}
            />
          ) : (
            <AnswerBox key={run.session.attempts.length} lang={profile.speechLang} autoSubmitSpeech={profile.autoSubmitSpeech} onSubmit={submitWritten} />
          ))}
        {phase === "feedback" && last && <Feedback attempt={last.attempt} grade={last.grade} note={note} onContinue={advance} onOverride={override} />}
      </div>
    </main>
  );
}

export default function LearnPage() {
  return (
    <Suspense fallback={<main className="wrap" />}>
      <LearnInner />
    </Suspense>
  );
}
