"use client";
import { useEffect, useState } from "react";
import type { Grade } from "@/lib/grade";
import type { AnswerMethod, Attempt } from "@/lib/types";
import { useSpeech } from "@/lib/useSpeech";

/** Text box + microphone. Calls onSubmit with what was typed or said. */
export function AnswerBox({
  lang,
  autoSubmitSpeech,
  onSubmit,
}: {
  lang: string;
  autoSubmitSpeech: boolean;
  onSubmit: (given: string, method: AnswerMethod, alternatives?: string[]) => void;
}) {
  const speech = useSpeech(lang);
  const [input, setInput] = useState("");
  const [method, setMethod] = useState<AnswerMethod>("typed");
  const [alts, setAlts] = useState<string[] | undefined>();

  const send = (given: string, how: AnswerMethod, a?: string[]) => {
    speech.stop();
    onSubmit(given, how, a);
  };

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        send(input, method, method === "spoken" ? alts : undefined);
      }}
    >
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input
          type="text"
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={speech.listening ? "Listening…" : "Type your answer"}
          value={speech.listening ? speech.interim : input}
          onChange={(e) => {
            setInput(e.target.value);
            setMethod("typed");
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
                : speech.start((a) => {
                    setInput(a[0] ?? "");
                    setMethod("spoken");
                    setAlts(a);
                    if (autoSubmitSpeech) send(a[0] ?? "", "spoken", a);
                  })
            }
          >
            🎤
          </button>
        )}
      </div>
      {speech.error && <div className="small" style={{ color: "var(--bad)" }}>{speech.error}</div>}
      <div className="row between">
        <button type="button" className="btn sm" onClick={() => send("", "typed")}>Don’t know</button>
        <button type="submit" className="btn primary">Check answer</button>
      </div>
    </form>
  );
}

/** Multiple-choice options; pick by click, number keys 1–4, or by saying the answer. */
export function ChoiceBox({
  options,
  lang,
  onPick,
  matchSpoken,
}: {
  options: string[];
  lang: string;
  onPick: (index: number, method: AnswerMethod, heard?: string) => void;
  matchSpoken: (alts: string[]) => { index: number; heard: string };
}) {
  const speech = useSpeech(lang);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) onPick(n - 1, "typed");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [options, onPick]);

  return (
    <div className="stack">
      <div className="choices">
        {options.map((o, i) => (
          <button key={i} className="btn choice" onClick={() => onPick(i, "typed")}>
            <span className="choice-num">{i + 1}</span> {o}
          </button>
        ))}
      </div>
      <div className="row between">
        <button className="btn sm" onClick={() => onPick(-1, "typed")}>Don’t know</button>
        {speech.supported && (
          <button
            className={`btn sm mic ${speech.listening ? "on" : ""}`}
            onClick={() =>
              speech.listening
                ? speech.stop()
                : speech.start((alts) => {
                    const m = matchSpoken(alts);
                    onPick(m.index, "spoken", m.heard);
                  })
            }
          >
            🎤 {speech.listening ? speech.interim || "Listening…" : "Say your answer"}
          </button>
        )}
      </div>
      {speech.error && <div className="small" style={{ color: "var(--bad)" }}>{speech.error}</div>}
      <div className="small muted hide-sm">Tip: press <kbd>1</kbd>–<kbd>{options.length}</kbd> to choose.</div>
    </div>
  );
}

/** Result after an answer, with Continue and “I was right”. */
export function Feedback({
  attempt,
  grade,
  note,
  onContinue,
  onOverride,
}: {
  attempt: Attempt;
  grade: Grade;
  note?: React.ReactNode;
  onContinue: () => void;
  onOverride?: () => void;
}) {
  const said = attempt.method === "spoken" ? "said" : attempt.format === "mc" ? "chose" : "wrote";
  return (
    <div className="stack">
      <div className={`feedback ${attempt.result}`}>
        {attempt.result === "correct" && <b>✓ Correct!{attempt.overridden ? " (marked right)" : ""}</b>}
        {attempt.result === "close" && (
          <>
            <b>✓ Almost — counted correct.</b> {grade.kind === "spelling" ? "Check the spelling:" : "The full answer is:"}{" "}
            <b>{attempt.expected}</b>
          </>
        )}
        {attempt.result === "wrong" && (
          <>
            <b>✗ Not quite.</b>
            <div style={{ marginTop: 6 }}>Correct answer: <b>{attempt.expected}</b></div>
            <div className="small">
              You {said}: {attempt.given || <i>(nothing)</i>}
              {grade.kind === "partial" && " — that’s only part of it."}
              {grade.kind === "spelling" && " — close! Watch the spelling."}
            </div>
          </>
        )}
        {note && <div className="small" style={{ marginTop: 8 }}>{note}</div>}
      </div>
      <div className="row between">
        {onOverride && attempt.result === "wrong" && attempt.given && attempt.format !== "mc" ? (
          <button className="btn sm" onClick={onOverride}>I was right</button>
        ) : (
          <span />
        )}
        <button className="btn primary" autoFocus onClick={onContinue}>
          Continue <span className="hide-sm small">(Enter)</span>
        </button>
      </div>
    </div>
  );
}
