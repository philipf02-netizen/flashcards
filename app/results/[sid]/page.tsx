"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ReportView from "@/components/ReportView";
import SendReport from "@/components/SendReport";
import { buildReport, type Report } from "@/lib/report";
import { getProfile, getSession, getSet } from "@/lib/storage";
import type { Partner } from "@/lib/types";

export default function Results() {
  const { sid } = useParams<{ sid: string }>();
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [setId, setSetId] = useState("");
  const [partners, setPartners] = useState<Partner[]>([]);

  useEffect(() => {
    const s = getSession(sid);
    if (!s) return setReport(null);
    setSetId(s.setId);
    setReport(buildReport(s, getSet(s.setId)?.cards));
    setPartners(getProfile().partners);
  }, [sid]);

  if (report === undefined) return <main className="wrap" />;
  if (report === null) return <main className="wrap">Session not found.</main>;
  return (
    <main className="wrap stack narrow">
      <Link href={`/sets/${setId}`} className="small">← Back to set</Link>
      <div className="panel"><ReportView r={report} /></div>
      <SendReport report={report} partners={partners} />
    </main>
  );
}
