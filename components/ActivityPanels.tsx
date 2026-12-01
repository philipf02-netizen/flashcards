"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { listActivity, listNotes, type ActivityItem, type CoachNote } from "@/lib/api";

export function CoachNotes({ studentId }: { studentId: string }) {
  const [notes, setNotes] = useState<CoachNote[]>([]);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    listNotes(studentId).then(setNotes).catch(() => setNotes([]));
  }, [studentId]);
  if (!notes.length) return null;
  const shown = showAll ? notes : notes.slice(0, 1);
  return (
    <section className="panel stack coach">
      <div className="row between">
        <h2>📝 Coach notes from Claude</h2>
        {notes.length > 1 && (
          <button className="btn sm" onClick={() => setShowAll((v) => !v)}>{showAll ? "Show latest only" : `Show all ${notes.length}`}</button>
        )}
      </div>
      {shown.map((n) => (
        <div key={n.id} className="stack" style={{ gap: 6 }}>
          <div className="row between">
            <b>{n.title}</b>
            <span className="small muted">{new Date(n.createdAt).toLocaleString()}</span>
          </div>
          <div style={{ whiteSpace: "pre-wrap" }}>{n.body}</div>
          {n.practiceSetId && (
            <div>
              <Link className="btn sm primary" href={`/sets/${n.practiceSetId}`}>Open the practice set →</Link>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

const LABEL: Record<string, string> = {
  signup: "Created the account",
  login: "Logged in",
  set_created: "Created a set",
  set_edited: "Edited a set",
  set_deleted: "Deleted a set (history kept)",
  flashcards_viewed: "Flipped through flashcards",
  learn_started: "Started Learn",
  test_started: "Started Test",
  session_finished: "Finished a session",
  session_quit: "Left a session early",
  report_shared: "Shared a report",
  report_emailed: "Emailed a report",
  report_link_copied: "Copied a report link",
  settings_saved: "Changed settings",
  practice_set_added_by_claude: "Claude added a practice set",
  coach_note_added: "Claude wrote a coach note",
};

function describe(a: ActivityItem) {
  const d = a.detail ?? {};
  if (a.type === "session_finished")
    return `${d.mode === "learn" ? "Learn" : "Test"}: ${d.answers ?? "?"} answers, ${d.wrong ?? 0} wrong, ${d.minutes ?? 0} min`;
  if (a.type === "flashcards_viewed") return `${d.cardsSeen ?? "?"} cards, ${d.flips ?? 0} flips, ${Math.round(Number(d.seconds ?? 0) / 60)} min`;
  if (a.type === "set_created" || a.type === "set_edited" || a.type === "practice_set_added_by_claude") return `${d.cards ?? ""} cards`;
  if (a.type === "coach_note_added") return String(d.title ?? "");
  return "";
}

export function ActivityFeed({ studentId }: { studentId: string }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    listActivity(studentId).then(setItems).catch(() => setItems([]));
  }, [studentId]);
  if (!items?.length) return null;
  const shown = all ? items : items.slice(0, 12);
  return (
    <section className="panel stack">
      <h2>Activity</h2>
      <table className="cards small">
        <tbody>
          {shown.map((a, i) => (
            <tr key={i}>
              <td style={{ whiteSpace: "nowrap" }} className="muted">{new Date(a.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td>
                {LABEL[a.type] ?? a.type}
                {a.setTitle && <> · <Link href={`/sets/${a.setId}`}>{a.setTitle}</Link></>}
                {describe(a) && <span className="muted"> · {describe(a)}</span>}
              </td>
              <td className="muted">{a.type === "coach_note_added" || a.type === "practice_set_added_by_claude" ? "Claude" : a.byName}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {items.length > 12 && !all && <button className="btn sm" onClick={() => setAll(true)}>Show more</button>}
    </section>
  );
}
