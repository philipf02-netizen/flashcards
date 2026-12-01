"use client";
import { useEffect, useState } from "react";
import ReportView from "@/components/ReportView";
import { decodeReport, type Report } from "@/lib/report";

/** Public read-only report. The whole report is encoded in the URL after “#”, so nothing is stored on a server. */
export default function SharedReport() {
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (!h) return setErr("This report link is empty.");
    decodeReport(h).then(setR).catch(() => setErr("This report link looks incomplete or damaged. Ask for it to be sent again."));
  }, []);

  return (
    <main className="wrap narrow stack">
      {err && <div className="notice">{err}</div>}
      {r && <div className="panel"><ReportView r={r} /></div>}
      {r && <p className="small muted">This is a read-only progress report shared by the student.</p>}
    </main>
  );
}
