"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ActivityFeed, CoachNotes } from "@/components/ActivityPanels";
import { InsightList } from "@/components/ReportView";
import { analyze } from "@/lib/analyze";
import { createSet, listSessions, listSets } from "@/lib/api";
import { uid } from "@/lib/prefs";
import { parseCards } from "@/lib/parse";
import { SAMPLE_TEXT, SAMPLE_TITLE } from "@/lib/sample";
import type { CardSet, Session } from "@/lib/types";

/** A student's sets, recent sessions and weak spots. Used by students (own home) and parents/teachers. */
export default function StudentOverview({ studentId, studentName, isStudent }: { studentId: string; studentName: string; isStudent: boolean }) {
  const [sets, setSets] = useState<CardSet[] | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState("");

  const load = () =>
    Promise.all([listSets(isStudent ? undefined : studentId), listSessions({ student: studentId })])
      .then(([a, b]) => {
        setSets(a);
        setSessions(b);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const overall = useMemo(() => {
    if (!sets || !sessions.length) return null;
    const recent = sessions.filter((s) => s.startedAt > Date.now() - 30 * 864e5);
    const attempts = [...recent].reverse().flatMap((s) => s.attempts.map((a) => ({ ...a, sessionId: s.id })));
    return attempts.length ? analyze(attempts, sets.flatMap((s) => s.cards)) : null;
  }, [sets, sessions]);

  async function addSample() {
    const set = await createSet({
      studentId,
      title: SAMPLE_TITLE,
      description: "Try it out: a few capitals, rivers and times tables.",
      cards: parseCards(SAMPLE_TEXT).map((r) => ({ id: uid(), ...r })),
    });
    window.location.href = `/sets/${set.id}`;
  }

  if (error) return <div className="notice">{error}</div>;
  if (!sets) return <div className="muted">Loading…</div>;

  const lastBySet = new Map<string, Session>();
  for (const s of sessions) if (!lastBySet.has(s.setId)) lastBySet.set(s.setId, s);
  const newHref = isStudent ? "/sets/new" : `/sets/new?student=${studentId}`;

  return (
    <div className="stack">
      <CoachNotes studentId={studentId} />
      <div className="row between">
        <h2>{isStudent ? "My sets" : `${studentName}’s sets`}</h2>
        <Link className="btn primary" href={newHref}>+ New set{isStudent ? "" : ` for ${studentName}`}</Link>
      </div>

      {sets.length === 0 ? (
        <div className="panel stack" style={{ textAlign: "center", padding: 32 }}>
          <p className="muted">No sets yet. Paste or upload terms and definitions — or try a sample set.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link className="btn primary" href={newHref}>Create a set</Link>
            <button className="btn" onClick={addSample}>Add a sample set</button>
          </div>
        </div>
      ) : (
        <div className="grid">
          {sets.map((s) => {
            const last = lastBySet.get(s.id);
            const acc = last ? analyze(last.attempts, s.cards).firstTryAccuracy : null;
            return (
              <Link key={s.id} href={`/sets/${s.id}`} className="panel setcard">
                <h3>{s.title}</h3>
                <div className="muted small">{s.cards.length} cards</div>
                {last ? (
                  <div className="small" style={{ marginTop: 8 }}>
                    Last studied {new Date(last.startedAt).toLocaleDateString()} ·{" "}
                    <span className={`tag ${acc! >= 85 ? "good" : acc! >= 60 ? "warn" : "bad"}`}>{acc}% first try</span>
                  </div>
                ) : (
                  <div className="small muted" style={{ marginTop: 8 }}>Not studied yet</div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {overall && (
        <section className="panel stack">
          <div className="row between">
            <h2>Weak spots — last 30 days</h2>
            <span className="muted small">{overall.firstTryAccuracy}% right on first try overall</span>
          </div>
          <InsightList insights={overall.insights} />
        </section>
      )}

      {sessions.length > 0 && (
        <section className="panel stack">
          <h2>Recent study sessions</h2>
          <table className="cards">
            <thead><tr><th>When</th><th>Set</th><th>Mode</th><th>First try</th><th /></tr></thead>
            <tbody>
              {sessions.slice(0, 15).map((s) => {
                const set = sets.find((x) => x.id === s.setId);
                return (
                  <tr key={s.id}>
                    <td className="small">{new Date(s.startedAt).toLocaleString()}</td>
                    <td>{s.setTitle}</td>
                    <td className="small">{s.mode === "learn" ? "Learn" : "Study"}{!s.finishedAt && <span className="tag warn" style={{ marginLeft: 6 }}>unfinished</span>}</td>
                    <td>{analyze(s.attempts, set?.cards).firstTryAccuracy}%</td>
                    <td><Link href={`/results/${s.id}`}>Report</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      <ActivityFeed studentId={studentId} />
    </div>
  );
}
