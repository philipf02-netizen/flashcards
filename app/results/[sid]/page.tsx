"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import ReportView from "@/components/ReportView";
import SendReport, { reportRecipients } from "@/components/SendReport";
import { getSession } from "@/lib/api";
import { buildReport, type Report } from "@/lib/report";

export default function Results() {
  const { sid } = useParams<{ sid: string }>();
  const { me, profile } = useMe();
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [setId, setSetId] = useState("");

  useEffect(() => {
    getSession(sid)
      .then(({ session, cards }) => {
        setSetId(session.setId);
        setReport(buildReport(session, cards));
      })
      .catch(() => setReport(null));
  }, [sid]);

  if (report === undefined) return <main className="wrap muted">Loading…</main>;
  if (report === null) return <main className="wrap">Session not found.</main>;
  return (
    <main className="wrap stack narrow">
      <Link href={`/sets/${setId}`} className="small">← Back to set</Link>
      <div className="panel"><ReportView r={report} /></div>
      {me?.user?.role === "student" && <SendReport report={report} partners={reportRecipients(me, profile)} />}
    </main>
  );
}
