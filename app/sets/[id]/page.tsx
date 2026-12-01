"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { useSetWithHistory } from "@/components/StudySetup";
import { InsightList } from "@/components/ReportView";
import { analyze } from "@/lib/analyze";
import { deleteSet, logEvent } from "@/lib/api";
import type { CardSet } from "@/lib/types";

function FlipCards({ set }: { set: CardSet }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [order, setOrder] = useState(() => set.cards.map((_, k) => k));
  const card = set.cards[order[i]];

  // Record flashcard use when the student leaves the page.
  const stats = useRef({ seen: new Set<number>(), flips: 0, start: Date.now() });
  useEffect(() => {
    stats.current.seen.add(order[i]);
  }, [i, order]);
  useEffect(() => {
    if (flipped) stats.current.flips++;
  }, [flipped]);
  useEffect(() => {
    const send = () => {
      const st = stats.current;
      if (st.flips === 0 && st.seen.size <= 1) return;
      logEvent("flashcards_viewed", set.id, { cardsSeen: st.seen.size, flips: st.flips, seconds: Math.round((Date.now() - st.start) / 1000) });
      stats.current = { seen: new Set(), flips: 0, start: Date.now() };
    };
    const onHide = () => document.visibilityState === "hidden" && send();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      send();
    };
  }, [set.id]);

  const go = useCallback(
    (d: number) => {
      setFlipped(false);
      setI((x) => Math.min(order.length - 1, Math.max(0, x + d)));
    },
    [order.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (!card) return null;
  return (
    <div className="stack">
      <div className={`flip ${flipped ? "flipped" : ""}`} onClick={() => setFlipped((f) => !f)} role="button" aria-label="Flip card">
        <div className="flip-inner">
          <div className="flip-face">{card.term}</div>
          <div className="flip-face back">{card.definition}</div>
        </div>
      </div>
      <div className="row between">
        <button className="btn" onClick={() => go(-1)} disabled={i === 0}>← Prev</button>
        <span className="muted small">
          {i + 1} / {order.length} · <span className="hide-sm">click or <kbd>space</kbd> to flip</span>
        </span>
        <button className="btn" onClick={() => go(1)} disabled={i === order.length - 1}>Next →</button>
      </div>
      <div style={{ textAlign: "center" }}>
        <button
          className="btn sm"
          onClick={() => {
            setOrder((o) => [...o].sort(() => Math.random() - 0.5));
            setI(0);
            setFlipped(false);
          }}
        >
          Shuffle
        </button>
      </div>
    </div>
  );
}

export default function SetPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useMe();
  const { set, sessions } = useSetWithHistory(id);
  const isStudent = me?.user?.role === "student";
  const ownerName = me?.students?.find((x) => x.id === set?.ownerId)?.name;

  const overall = useMemo(() => {
    if (!set || !sessions.length) return null;
    const attempts = [...sessions].reverse().flatMap((s) => s.attempts.map((a) => ({ ...a, sessionId: s.id })));
    return analyze(attempts, set.cards);
  }, [set, sessions]);

  const missedEver = useMemo(() => {
    const ids = new Set<string>();
    for (const s of sessions) for (const a of s.attempts) if (a.result === "wrong") ids.add(a.cardId);
    return set ? set.cards.filter((c) => ids.has(c.id)).length : 0;
  }, [sessions, set]);

  if (set === undefined) return <main className="wrap muted">Loading…</main>;
  if (set === null)
    return (
      <main className="wrap">
        Set not found. <Link href="/">Back to my sets</Link>
      </main>
    );

  function exportCsv() {
    const esc = (s = "") => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const csv = ["term,definition,topic", ...set!.cards.map((c) => [c.term, c.definition, c.category].map(esc).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${set!.title}.csv`;
    a.click();
  }

  return (
    <main className="wrap stack">
      <div>
        <Link href={isStudent ? "/" : `/students/${set.ownerId}`} className="small">← {isStudent ? "My sets" : `${ownerName ?? "Student"}’s sets`}</Link>
        <h1>{set.title}</h1>
        <div className="muted">
          {set.cards.length} cards{set.description ? ` · ${set.description}` : ""}
        </div>
      </div>

      <div className="row">
        <Link className="btn primary big" href={`/sets/${set.id}/learn`}>🧠 Learn</Link>
        <Link className="btn big" href={`/sets/${set.id}/study`}>🎯 Test yourself (type or speak)</Link>
        {missedEver > 0 && (
          <Link className="btn big" href={`/sets/${set.id}/learn?only=missed`}>Practice {missedEver} missed cards</Link>
        )}
      </div>

      <section className="stack">
        <h2>Flashcards</h2>
        <FlipCards set={set} />
      </section>

      {overall && (
        <section className="panel stack">
          <div className="row between">
            <h2>Weak spots across all sessions</h2>
            <span className="muted small">{sessions.length} session{sessions.length > 1 ? "s" : ""}</span>
          </div>
          {overall.byCategory.length > 1 && (
            <div className="row">
              {overall.byCategory.map((c) => (
                <span key={c.category} className={`tag ${c.accuracy >= 85 ? "good" : c.accuracy >= 60 ? "warn" : "bad"}`}>
                  {c.category}: {c.accuracy}%
                </span>
              ))}
            </div>
          )}
          <InsightList insights={overall.insights} />
        </section>
      )}

      {sessions.length > 0 && (
        <section className="panel stack">
          <h2>Study history</h2>
          <table className="cards">
            <thead>
              <tr><th>Date</th><th>Mode</th><th>First try</th><th>Missed</th><th /></tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const a = analyze(s.attempts, set.cards);
                return (
                  <tr key={s.id}>
                    <td>
                      {new Date(s.startedAt).toLocaleString()}
                      {!s.finishedAt && <span className="tag warn" style={{ marginLeft: 6 }}>unfinished</span>}
                    </td>
                    <td className="small">{s.mode === "learn" ? "Learn" : "Test"}</td>
                    <td>{a.firstTryAccuracy}%</td>
                    <td>{a.missedCards}</td>
                    <td><Link href={`/results/${s.id}`}>Report</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section className="stack">
        <h2>All cards</h2>
        <div className="panel">
          <table className="cards">
            <thead><tr><th>Term</th><th>Definition</th><th className="hide-sm">Topic</th></tr></thead>
            <tbody>
              {set.cards.map((c) => (
                <tr key={c.id}><td>{c.term}</td><td>{c.definition}</td><td className="hide-sm muted">{c.category}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row">
          <Link className="btn" href={`/sets/${set.id}/edit`}>Edit cards</Link>
          <button className="btn" onClick={exportCsv}>Export CSV</button>
          <button
            className="btn danger"
            onClick={() => {
              if (confirm(`Delete “${set.title}” and its study history?`)) {
                deleteSet(set.id).then(() => router.push(isStudent ? "/" : `/students/${set.ownerId}`));
              }
            }}
          >
            Delete set
          </button>
        </div>
      </section>
    </main>
  );
}
