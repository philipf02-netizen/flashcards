"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import ReportView from "@/components/ReportView";
import SendReport from "@/components/SendReport";
import { grade, type Grade } from "@/lib/grade";
import { buildReport } from "@/lib/report";
import { getProfile, getSessions, getSet, saveSession, uid } from "@/lib/storage";
import type { AnswerMethod, Attempt, Card, CardSet, Profile, Session } from "@/lib/types";
import { speak, useSpeech } from "@/lib/useSpeech";

type Prog = { missed: boolean; streak: number; done: boolean };
type Run = { queue: string[]; current: string | null; prog: Record<string, Prog>; session: Session };
type Phase = "setup" | "question" | "feedback" | "done";

const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** Updates progress for one answer and puts the card back in the queue if it still needs work. */
function apply(run: Run, cardId: string, correct: boolean, required: number): Run {
  const p = { ...(run.prog[cardId] ?? { missed: false, streak: 0, done: false }) };
  if (correct) {
    if (!p.missed) p.done = true;
    else {
      p.streak += 1;
      if (p.streak >= required) p.done = true;
    }
  } else {
    p.missed = true;
    p.streak = 0;
  }
  const queue = [...run.queue];
  if (!p.done) {
    // Space the retest out: a few other cards first, when there are any.
    const gap = correct ? 4 : 2;
    queue.splice(Math.min(queue.length, gap), 0, cardId);
  }
  return { ...run, queue, prog: { ...run.prog, [cardId]: p } };
}

function StudyInner() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const [set, setSet] = useState<CardSet | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [answerWith, setAnswerWith] = useState<"definition" | "term">("definition");
  const [onlyMissed, setOnlyMissed] = useState(search.get("only") === "missed");
  const [required, setRequired] = useState(3);
  const [phase, setPhase] = useState<Phase>("setup");
  const [run, setRun] = useState<Run | null>(null);
  const [snapshot, setSnapshot] = useState<Run | null>(null);
  const [last, setLast] = useState<{ attempt: Attempt; grade: Grade } | null>(null);
  const [input, setInput] = useState("");
  const method = useRef<AnswerMethod>("typed");
  const shownAt = useRef(Date.now());

  useEffect(() => {
    const s = getSet(id) ?? null;
    const p = getProfile();
    setSet(s);
    setProfile(p);
    setRequired(p.requiredCorrect);
  }, [id]);

  const speech = useSpeech(profile?.speechLang ?? "en-US");
  const byId = useMemo(() => new Map((set?.cards ?? []).map((c) => [c.id, c])), [set]);

  const missedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of getSessions(id)) for (const a of s.attempts) if (a.result === "wrong") ids.add(a.cardId);
    return ids;
  }, [id]);

  const current: Card | undefined = run?.current ? byId.get(run.current) : undefined;
  const promptText = current ? (answerWith === "definition" ? current.term : current.definition) : "";
  const expected = current ? (answerWith === "definition" ? current.definition : current.term) : "";

  // Read the prompt aloud when a new question appears.
  useEffect(() => {
    if (phase === "question" && profile?.readAloud && promptText) speak(promptText, profile.speechLang);
  }, [phase, run?.current, promptText, profile]);

  if (set === undefined || !profile) return <main className="wrap" />;
  if (set === null) return <main className="wrap">Set not found. <Link href="/">Back</Link></main>;

  function start() {
    const pool = onlyMissed ? set!.cards.filter((c) => missedIds.has(c.id)) : set!.cards;
    if (!pool.length) return;
    const ids = shuffle(pool.map((c) => c.id));
    const session: Session = {
      id: uid(),
      setId: set!.id,
      setTitle: set!.title + (onlyMissed ? " (missed cards)" : ""),
      studentName: profile!.studentName,
      answerWith,
      requiredCorrect: required,
      cardCount: ids.length,
      startedAt: Date.now(),
      attempts: [],
    };
    setRun({ queue: ids.slice(1), current: ids[0], prog: {}, session });
    setInput("");
    method.current = "typed";
    shownAt.current = Date.now();
    setPhase("question");
  }

  function submit(given: string, how: AnswerMethod, alternatives?: string[]) {
    if (!run || !current || phase !== "question") return;
    speech.stop();
    const strict = profile!.strictness === "strict";
    // For speech, pick whichever of the recognizer's guesses matches best.
    let best = { given, g: grade(given, expected, strict) };
    for (const alt of alternatives ?? []) {
      const g = grade(alt, expected, strict);
      const rank = (x: Grade) => (x.result === "correct" ? 2 : x.result === "close" ? 1 : 0);
      if (rank(g) > rank(best.g)) best = { given: alt, g };
    }
    const p = run.prog[current.id];
    const attempt: Attempt = {
      cardId: current.id,
      prompt: promptText,
      expected,
      given: best.given,
      method: how,
      result: best.g.result,
      kind: best.g.kind,
      similarity: Math.round(best.g.similarity * 100) / 100,
      retest: !!p?.missed,
      ms: Date.now() - shownAt.current,
      category: current.category,
      at: Date.now(),
    };
    const withAttempt = { ...run, session: { ...run.session, attempts: [...run.session.attempts, attempt] } };
    setSnapshot(withAttempt);
    const next = apply(withAttempt, current.id, attempt.result !== "wrong", required);
    setRun(next);
    saveSession(next.session);
    setLast({ attempt, grade: best.g });
    setPhase("feedback");
  }

  function override() {
    if (!snapshot || !last || !current) return;
    const attempts = [...snapshot.session.attempts];
    const fixed: Attempt = { ...last.attempt, result: "correct", overridden: true, kind: "other" };
    attempts[attempts.length - 1] = fixed;
    const base = { ...snapshot, session: { ...snapshot.session, attempts } };
    const next = apply(base, current.id, true, required);
    setRun(next);
    saveSession(next.session);
    setLast({ attempt: fixed, grade: { result: "correct", kind: "other", similarity: 1 } });
  }

  function advance() {
    if (!run) return;
    if (!run.queue.length) return finish(run);
    setRun({ ...run, current: run.queue[0], queue: run.queue.slice(1) });
    setInput("");
    method.current = "typed";
    shownAt.current = Date.now();
    setPhase("question");
  }

  function finish(r: Run) {
    const session = { ...r.session, finishedAt: Date.now() };
    saveSession(session);
    setRun({ ...r, session, current: null });
    setPhase("done");
  }

  // ---------- setup ----------
  if (phase === "setup") {
    return (
      <main className="wrap narrow stack">
        <Link href={`/sets/${set.id}`} className="small">← {set.title}</Link>
        <h1>Study: {set.title}</h1>
        <div className="panel stack">
          <label className="field">
            <span>I’ll be shown…</span>
            <select value={answerWith} onChange={(e) => setAnswerWith(e.target.value as "definition" | "term")}>
              <option value="definition">the term — and answer with the definition</option>
              <option value="term">the definition — and answer with the term</option>
            </select>
          </label>
          <label className="field">
            <span>A missed card must be answered correctly this many times before it’s done</span>
            <select value={required} onChange={(e) => setRequired(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}×</option>)}
            </select>
          </label>
          {missedIds.size > 0 && (
            <label className="check">
              <input type="checkbox" checked={onlyMissed} onChange={(e) => setOnlyMissed(e.target.checked)} />
              Only practice the {set.cards.filter((c) => missedIds.has(c.id)).length} cards I’ve missed before
            </label>
          )}
          <div className="small muted">
            Answer by typing, or press 🎤 and say the answer.
            {!speech.supported && " (Speaking isn’t supported in this browser — try Chrome, Edge or Safari.)"}
          </div>
          {!profile.studentName && (
            <div className="notice info small">
              Tip: add the student’s name and a parent/teacher in <Link href="/settings">Settings</Link> so results can be sent.
            </div>
          )}
          <button className="btn primary big" onClick={start}>Start</button>
        </div>
      </main>
    );
  }

  // ---------- done ----------
  if (phase === "done" && run) {
    const report = buildReport(run.session, set.cards);
    return (
      <main className="wrap narrow stack">
        <div className="panel" style={{ textAlign: "center" }}>
          {Object.values(run.prog).filter((x) => x.done).length >= run.session.cardCount ? (
            <>
              <h1>🎉 Session complete!</h1>
              <p className="muted">Every card was answered correctly{report.missed.length ? `, and each missed card ${required}× in a row` : ""}.</p>
            </>
          ) : (
            <>
              <h1>Session ended early</h1>
              <p className="muted">Here’s how it went so far.</p>
            </>
          )}
        </div>
        <div className="panel"><ReportView r={report} /></div>
        <SendReport report={report} partners={profile.partners} auto />
        <div className="row">
          <button className="btn primary" onClick={() => setPhase("setup")}>Study again</button>
          <Link className="btn" href={`/sets/${set.id}`}>Back to set</Link>
        </div>
      </main>
    );
  }

  // ---------- question / feedback ----------
  if (!run || !current) return null;
  const doneCount = Object.values(run.prog).filter((p) => p.done).length;
  const p = run.prog[current.id];
  const retest = phase === "question" ? p?.missed : snapshot?.prog[current.id]?.missed || last?.attempt.result === "wrong";
  const progAfter = run.prog[current.id];

  return (
    <main className="wrap narrow stack">
      <div className="row between small">
        <Link href={`/sets/${set.id}`}>✕ Exit</Link>
        <span className="muted">
          {doneCount} / {run.session.cardCount} mastered
        </span>
        <button className="btn sm" onClick={() => finish(run)}>End & see results</button>
      </div>
      <div className="progress"><div style={{ width: `${(doneCount / run.session.cardCount) * 100}%` }} /></div>

      <div className="panel stack">
        <div className="row between">
          <span className="small muted">{answerWith === "definition" ? "Term" : "Definition"}</span>
          <div className="row">
            {retest && phase === "question" && (
              <span className="tag warn">Retest · {p?.streak ?? 0}/{required} correct</span>
            )}
            {current.category && <span className="tag">{current.category}</span>}
            <button className="btn sm" onClick={() => speak(promptText, profile.speechLang)} aria-label="Read aloud">🔊</button>
          </div>
        </div>
        <div className="prompt">{promptText}</div>

        {phase === "question" && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              submit(input, method.current);
            }}
          >
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input
                key={run.current}
                type="text"
                autoFocus
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={speech.listening ? "Listening…" : "Type your answer"}
                value={speech.listening ? speech.interim : input}
                onChange={(e) => {
                  setInput(e.target.value);
                  method.current = "typed";
                }}
                aria-label="Your answer"
              />
              {speech.supported && (
                <button
                  type="button"
                  className={`btn mic ${speech.listening ? "on" : ""}`}
                  aria-label={speech.listening ? "Stop listening" : "Speak your answer"}
                  title="Speak your answer"
                  onClick={() =>
                    speech.listening
                      ? speech.stop()
                      : speech.start((alts) => {
                          setInput(alts[0] ?? "");
                          method.current = "spoken";
                          if (profile.autoSubmitSpeech) submit(alts[0] ?? "", "spoken", alts);
                        })
                  }
                >
                  🎤
                </button>
              )}
            </div>
            {speech.error && <div className="small" style={{ color: "var(--bad)" }}>{speech.error}</div>}
            <div className="row between">
              <button type="button" className="btn sm" onClick={() => submit("", "typed")}>Don’t know</button>
              <button type="submit" className="btn primary">Check answer</button>
            </div>
          </form>
        )}

        {phase === "feedback" && last && (
          <div className="stack">
            <div className={`feedback ${last.attempt.result}`}>
              {last.attempt.result === "correct" && (
                <b>✓ Correct!{last.attempt.overridden ? " (marked right)" : ""}</b>
              )}
              {last.attempt.result === "close" && (
                <>
                  <b>✓ Almost — counted correct.</b>{" "}
                  {last.grade.kind === "spelling" ? "Check the spelling:" : "The full answer is:"} <b>{expected}</b>
                </>
              )}
              {last.attempt.result === "wrong" && (
                <>
                  <b>✗ Not quite.</b>
                  <div style={{ marginTop: 6 }}>Correct answer: <b>{expected}</b></div>
                  <div className="small">
                    You {last.attempt.method === "spoken" ? "said" : "wrote"}: {last.attempt.given || <i>(nothing)</i>}
                    {last.grade.kind === "partial" && " — that’s only part of it."}
                    {last.grade.kind === "spelling" && " — close! Watch the spelling."}
                  </div>
                </>
              )}
              {progAfter && progAfter.missed && !progAfter.done && (
                <div className="small" style={{ marginTop: 8 }}>
                  This card will come back. Get it right {required - progAfter.streak} more time{required - progAfter.streak === 1 ? "" : "s"} to master it.
                </div>
              )}
              {progAfter?.done && progAfter.missed && <div className="small" style={{ marginTop: 8 }}>⭐ Mastered!</div>}
            </div>
            <div className="row between">
              {last.attempt.result === "wrong" && last.attempt.given ? (
                <button className="btn sm" onClick={override}>I was right</button>
              ) : (
                <span />
              )}
              <button className="btn primary" autoFocus onClick={advance}>
                Continue <span className="hide-sm small">(Enter)</span>
              </button>
            </div>
          </div>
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
