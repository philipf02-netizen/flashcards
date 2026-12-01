"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AnswerBox, Feedback } from "@/components/AnswerParts";
import { useMe } from "@/components/MeProvider";
import SessionDone from "@/components/SessionDone";
import { DirectionPicker, missedCardIds, RequiredPicker, useSetWithHistory } from "@/components/StudySetup";
import { saveSession } from "@/lib/api";
import { gradeBest, pickDir, shuffle, sides, type Dir } from "@/lib/engine";
import type { Grade } from "@/lib/grade";
import { uid } from "@/lib/prefs";
import type { AnswerMethod, Attempt, Direction, Session } from "@/lib/types";
import { speak } from "@/lib/useSpeech";

type Prog = { missed: boolean; streak: number; done: boolean };
type Run = { queue: string[]; current: string | null; dir: Dir; prog: Record<string, Prog>; session: Session };
type Phase = "setup" | "question" | "feedback" | "done";

/** Updates progress for one answer and puts the card back in the queue if it still needs work. */
function apply(run: Run, cardId: string, correct: boolean, required: number): Run {
  const p = { ...(run.prog[cardId] ?? { missed: false, streak: 0, done: false }) };
  if (correct) {
    if (!p.missed) p.done = true;
    else if (++p.streak >= required) p.done = true;
  } else {
    p.missed = true;
    p.streak = 0;
  }
  const queue = [...run.queue];
  if (!p.done) queue.splice(Math.min(queue.length, correct ? 4 : 2), 0, cardId); // space out retests
  return { ...run, queue, prog: { ...run.prog, [cardId]: p } };
}

function StudyInner() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const { me, profile } = useMe();
  const { set, sessions } = useSetWithHistory(id);
  const [direction, setDirection] = useState<Direction>("definition");
  const [onlyMissed, setOnlyMissed] = useState(search.get("only") === "missed");
  const [required, setRequired] = useState(profile.requiredCorrect);
  const [phase, setPhase] = useState<Phase>("setup");
  const [run, setRun] = useState<Run | null>(null);
  const [snapshot, setSnapshot] = useState<Run | null>(null);
  const [last, setLast] = useState<{ attempt: Attempt; grade: Grade } | null>(null);
  const [saveError, setSaveError] = useState("");
  const [shownAt, setShownAt] = useState(0);
  const isStudent = me?.user?.role === "student" && me.user.id === set?.ownerId;

  useEffect(() => setRequired(profile.requiredCorrect), [profile.requiredCorrect]);

  const byId = useMemo(() => new Map((set?.cards ?? []).map((c) => [c.id, c])), [set]);
  const missedIds = useMemo(() => missedCardIds(sessions), [sessions]);
  const current = run?.current ? byId.get(run.current) : undefined;
  const qa = current && run ? sides(current, run.dir) : null;

  useEffect(() => {
    if (phase === "question" && profile.readAloud && qa) speak(qa.prompt, profile.speechLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, run?.current, run?.dir]);

  if (set === undefined) return <main className="wrap muted">Loading…</main>;
  if (set === null) return <main className="wrap">Set not found. <Link href="/">Back</Link></main>;

  const persist = (s: Session) => {
    if (!isStudent) return;
    saveSession(s).then(() => setSaveError("")).catch((e) => setSaveError(e.message));
  };

  function start() {
    const pool = onlyMissed ? set!.cards.filter((c) => missedIds.has(c.id)) : set!.cards;
    if (!pool.length) return;
    const ids = shuffle(pool.map((c) => c.id));
    const session: Session = {
      id: uid(),
      setId: set!.id,
      setTitle: set!.title + (onlyMissed ? " (missed cards)" : ""),
      studentName: me?.user?.name ?? "",
      mode: "study",
      answerWith: direction,
      requiredCorrect: required,
      cardCount: ids.length,
      startedAt: Date.now(),
      attempts: [],
    };
    setRun({ queue: ids.slice(1), current: ids[0], dir: pickDir(direction), prog: {}, session });
    setShownAt(Date.now());
    setPhase("question");
  }

  function submit(given: string, how: AnswerMethod, alternatives?: string[]) {
    if (!run || !current || !qa || phase !== "question") return;
    const best = gradeBest(given, alternatives, qa.answer, profile.strictness === "strict");
    const attempt: Attempt = {
      cardId: current.id,
      format: "written",
      prompt: qa.prompt,
      expected: qa.answer,
      given: best.given,
      method: how,
      result: best.g.result,
      kind: best.g.kind,
      similarity: Math.round(best.g.similarity * 100) / 100,
      retest: !!run.prog[current.id]?.missed,
      ms: Date.now() - shownAt,
      category: current.category,
      at: Date.now(),
    };
    const withAttempt = { ...run, session: { ...run.session, attempts: [...run.session.attempts, attempt] } };
    setSnapshot(withAttempt);
    const next = apply(withAttempt, current.id, attempt.result !== "wrong", required);
    setRun(next);
    persist(next.session);
    setLast({ attempt, grade: best.g });
    setPhase("feedback");
  }

  function override() {
    if (!snapshot || !last || !current) return;
    const attempts = [...snapshot.session.attempts];
    const fixed: Attempt = { ...last.attempt, result: "correct", overridden: true, kind: "other" };
    attempts[attempts.length - 1] = fixed;
    const next = apply({ ...snapshot, session: { ...snapshot.session, attempts } }, current.id, true, required);
    setRun(next);
    persist(next.session);
    setLast({ attempt: fixed, grade: { result: "correct", kind: "other", similarity: 1 } });
  }

  function advance() {
    if (!run) return;
    if (!run.queue.length) return finish(run);
    setRun({ ...run, current: run.queue[0], queue: run.queue.slice(1), dir: pickDir(direction) });
    setShownAt(Date.now());
    setPhase("question");
  }

  function finish(r: Run) {
    const session = { ...r.session, finishedAt: Date.now() };
    persist(session);
    setRun({ ...r, session, current: null });
    setPhase("done");
  }

  if (phase === "setup") {
    const missedCount = set.cards.filter((c) => missedIds.has(c.id)).length;
    return (
      <main className="wrap narrow stack">
        <Link href={`/sets/${set.id}`} className="small">← {set.title}</Link>
        <h1>Study: {set.title}</h1>
        <div className="panel stack">
          <DirectionPicker value={direction} onChange={setDirection} />
          <RequiredPicker value={required} onChange={setRequired} />
          {missedCount > 0 && (
            <label className="check">
              <input type="checkbox" checked={onlyMissed} onChange={(e) => setOnlyMissed(e.target.checked)} />
              Only practice the {missedCount} cards I’ve missed before
            </label>
          )}
          <div className="small muted">Answer by typing, or press 🎤 and say the answer.</div>
          {!isStudent && <div className="notice info small">You’re trying this as a parent/teacher — results won’t be saved.</div>}
          <button className="btn primary big" onClick={start}>Start</button>
        </div>
      </main>
    );
  }

  if (phase === "done" && run) {
    const allDone = Object.values(run.prog).filter((x) => x.done).length >= run.session.cardCount;
    return <SessionDone session={run.session} cards={set.cards} allMastered={allDone} saveError={saveError} onAgain={() => setPhase("setup")} />;
  }

  if (!run || !current || !qa) return null;
  const doneCount = Object.values(run.prog).filter((p) => p.done).length;
  const p = run.prog[current.id];
  const progAfter = run.prog[current.id];

  return (
    <main className="wrap narrow stack">
      <div className="row between small">
        <Link href={`/sets/${set.id}`}>✕ Exit</Link>
        <span className="muted">{doneCount} / {run.session.cardCount} mastered</span>
        <button className="btn sm" onClick={() => finish(run)}>End & see results</button>
      </div>
      <div className="progress"><div style={{ width: `${(doneCount / run.session.cardCount) * 100}%` }} /></div>

      <div className="panel stack">
        <div className="row between">
          <span className="small muted">{run.dir === "definition" ? "Term → write the definition" : "Definition → write the term"}</span>
          <div className="row">
            {phase === "question" && p?.missed && <span className="tag warn">Retest · {p.streak}/{required} correct</span>}
            {current.category && <span className="tag">{current.category}</span>}
            <button className="btn sm" onClick={() => speak(qa.prompt, profile.speechLang)} aria-label="Read aloud">🔊</button>
          </div>
        </div>
        <div className="prompt">{qa.prompt}</div>

        {phase === "question" && (
          <AnswerBox key={`${run.session.attempts.length}`} lang={profile.speechLang} autoSubmitSpeech={profile.autoSubmitSpeech} onSubmit={submit} />
        )}
        {phase === "feedback" && last && (
          <Feedback
            attempt={last.attempt}
            grade={last.grade}
            onContinue={advance}
            onOverride={override}
            note={
              progAfter?.missed && !progAfter.done ? (
                <>This card will come back. Get it right {required - progAfter.streak} more time{required - progAfter.streak === 1 ? "" : "s"} in a row to master it.</>
              ) : progAfter?.done && progAfter.missed ? (
                <>⭐ Mastered!</>
              ) : undefined
            }
          />
        )}
      </div>
    </main>
  );
}

export default function StudyPage() {
  return (
    <Suspense fallback={<main className="wrap" />}>
      <StudyInner />
    </Suspense>
  );
}
