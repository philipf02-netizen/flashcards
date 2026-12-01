"use client";
import Link from "next/link";
import { useState } from "react";
import { useMe } from "@/components/MeProvider";
import StudentOverview from "@/components/StudentOverview";
import { importLocal, linkStudent } from "@/lib/api";
import { localData, markImported } from "@/lib/storage";

function ImportBanner() {
  const [data, setData] = useState(() => localData());
  const [msg, setMsg] = useState("");
  if (!data) return msg ? <div className="notice info small">{msg}</div> : null;
  return (
    <div className="notice info row between">
      <span>
        This browser has <b>{data.sets.length} set{data.sets.length > 1 ? "s" : ""}</b> saved from before accounts. Move them into your account?
      </span>
      <div className="row">
        <button
          className="btn sm primary"
          onClick={async () => {
            const r = await importLocal(data);
            markImported();
            setData(null);
            setMsg(`Imported ${r.sets} sets and ${r.sessions} study sessions.`);
            setTimeout(() => window.location.reload(), 1200);
          }}
        >
          Import
        </button>
        <button className="btn sm" onClick={() => { markImported(); setData(null); }}>No thanks</button>
      </div>
    </div>
  );
}

function GuardianHome() {
  const { me, reload } = useMe();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const students = me?.students ?? [];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await linkStudent(code);
      setCode("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <main className="wrap stack">
      <h1>Hi {me?.user?.name}</h1>
      {students.length === 0 && (
        <p className="muted">
          Link a student to see their study history and weak spots. The student finds their <b>link code</b> on their
          Settings page after creating a student account.
        </p>
      )}
      {students.length > 0 && (
        <div className="grid">
          {students.map((s) => (
            <Link key={s.id} href={`/students/${s.id}`} className="panel setcard">
              <h3>{s.name}</h3>
              <div className="small muted">{s.email}</div>
              <div className="small" style={{ marginTop: 8 }}>View progress, weak spots and sets →</div>
            </Link>
          ))}
        </div>
      )}
      <form className="panel row" onSubmit={add}>
        <b>Add a student:</b>
        <input type="text" placeholder="Link code, e.g. K7Q2MX" value={code} onChange={(e) => setCode(e.target.value)} style={{ maxWidth: 220 }} aria-label="Student link code" />
        <button className="btn primary" disabled={!code.trim()}>Add</button>
        {error && <span className="small" style={{ color: "var(--bad)" }}>{error}</span>}
      </form>
    </main>
  );
}

export default function Home() {
  const { me } = useMe();
  if (!me?.user) return null;
  if (me.user.role === "guardian") return <GuardianHome />;
  return (
    <main className="wrap stack">
      <ImportBanner />
      {(me.guardians?.length ?? 0) === 0 && (
        <div className="notice info small">
          Want a parent or teacher to follow your progress? Give them your link code <b>{me.user.linkCode}</b> (also on{" "}
          <Link href="/settings">Settings</Link>).
        </div>
      )}
      <StudentOverview studentId={me.user.id} studentName={me.user.name} isStudent />
    </main>
  );
}
