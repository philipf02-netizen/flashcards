"use client";
import Link from "next/link";
import { useMe } from "@/components/MeProvider";
import ReportView from "@/components/ReportView";
import SendReport, { reportRecipients } from "@/components/SendReport";
import { buildReport } from "@/lib/report";
import type { Card, Session } from "@/lib/types";

export default function SessionDone({
  session,
  cards,
  allMastered,
  saveError,
  onAgain,
}: {
  session: Session;
  cards: Card[];
  allMastered: boolean;
  saveError?: string;
  onAgain: () => void;
}) {
  const { me, profile } = useMe();
  const report = buildReport(session, cards);
  const isStudent = me?.user?.role === "student";
  return (
    <main className="wrap narrow stack">
      <div className="panel" style={{ textAlign: "center" }}>
        {allMastered ? (
          <>
            <h1>🎉 Session complete!</h1>
            <p className="muted">
              Every card was answered correctly{report.missed.length ? `, and each missed card ${session.requiredCorrect}× in a row` : ""}.
            </p>
          </>
        ) : (
          <>
            <h1>Session ended early</h1>
            <p className="muted">Here’s how it went so far.</p>
          </>
        )}
        {isStudent && !saveError && (me?.guardians?.length ?? 0) > 0 && (
          <p className="small">✓ Saved — {me!.guardians!.map((g) => g.name).join(", ")} can see these results.</p>
        )}
        {saveError && <div className="notice small">Couldn’t save to your account: {saveError}</div>}
        {!isStudent && <p className="small muted">Practice session — results aren’t saved for parent/teacher accounts.</p>}
      </div>
      <div className="panel"><ReportView r={report} /></div>
      {isStudent && <SendReport report={report} partners={reportRecipients(me, profile)} auto />}
      <div className="row">
        <button className="btn primary" onClick={onAgain}>Study again</button>
        <Link className="btn" href={`/sets/${session.setId}`}>Back to set</Link>
      </div>
    </main>
  );
}
