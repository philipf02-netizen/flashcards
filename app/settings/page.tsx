"use client";
import { useEffect, useRef, useState } from "react";
import ClaudeAccess from "@/components/ClaudeAccess";
import { useMe } from "@/components/MeProvider";
import { linkStudent, logEvent, unlink, updateMe } from "@/lib/api";
import { uid } from "@/lib/prefs";
import type { Partner, PartnerRole, Profile } from "@/lib/types";

const ROLES: PartnerRole[] = ["Parent", "Teacher", "Tutor", "Coach", "Other"];

export default function Settings() {
  const { me, profile, reload } = useMe();
  const [p, setP] = useState<Profile>(profile);
  const [name, setName] = useState(me?.user?.name ?? "");
  const [saved, setSaved] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [serverEmail, setServerEmail] = useState<boolean | null>(null);

  // Save automatically shortly after any change.
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      save().catch(() => setSaved(false));
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, name]);

  useEffect(() => {
    fetch("/api/send-report").then((r) => r.json()).then((d) => setServerEmail(!!d.enabled)).catch(() => setServerEmail(false));
  }, []);

  const user = me?.user;
  if (!user) return null;
  const isStudent = user.role === "student";

  const set = (patch: Partial<Profile>) => {
    dirty.current = true;
    setP({ ...p, ...patch });
    setSaved(false);
  };
  const setPartner = (i: number, patch: Partial<Partner>) => set({ partners: p.partners.map((x, k) => (k === i ? { ...x, ...patch } : x)) });

  async function save() {
    const { studentName: _ignored, ...prefs } = { ...p, partners: p.partners.filter((x) => x.email.trim()) };
    void _ignored;
    dirty.current = false;
    await updateMe({ name: name.trim() || undefined, prefs });
    logEvent("settings_saved");
    await reload();
    setSaved(true);
  }

  return (
    <main className="wrap narrow stack">
      <h1>Settings</h1>

      <div className="panel stack">
        <h2>Account</h2>
        <div className="small muted">
          {user.email} · {isStudent ? "Student account" : "Parent / teacher account"}
        </div>
        <label className="field">
          <span>Name</span>
          <input type="text" value={name} onChange={(e) => { dirty.current = true; setName(e.target.value); setSaved(false); }} />
        </label>
      </div>

      {isStudent ? (
        <div className="panel stack">
          <h2>Parents & teachers</h2>
          <div>
            Your link code: <b style={{ fontSize: "1.3rem", letterSpacing: ".1em" }}>{user.linkCode}</b>
            <div className="small muted">
              A parent or teacher creates a “Parent or teacher” account, then enters this code to follow your progress.
            </div>
          </div>
          {(me.guardians ?? []).map((g) => (
            <div key={g.id} className="row between">
              <div>
                <b>{g.name}</b> <span className="small muted">{g.email}</span>
              </div>
              <button className="btn sm danger" onClick={() => confirm(`Stop sharing with ${g.name}?`) && unlink(g.id).then(reload)}>Remove</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel stack">
          <h2>Students</h2>
          {(me.students ?? []).map((s) => (
            <div key={s.id} className="row between">
              <div>
                <b>{s.name}</b> <span className="small muted">{s.email}</span>
              </div>
              <button className="btn sm danger" onClick={() => confirm(`Unlink ${s.name}?`) && unlink(s.id).then(reload)}>Unlink</button>
            </div>
          ))}
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const r = await linkStudent(code);
                setCode("");
                setMsg(`Linked to ${r.student.name}.`);
                await reload();
              } catch (err) {
                setMsg(err instanceof Error ? err.message : "Failed");
              }
            }}
          >
            <input type="text" placeholder="Student’s link code" value={code} onChange={(e) => setCode(e.target.value)} style={{ maxWidth: 220 }} aria-label="Student link code" />
            <button className="btn" disabled={!code.trim()}>Add student</button>
          </form>
          {msg && <div className="small">{msg}</div>}
        </div>
      )}

      {isStudent && (
        <div className="panel stack">
          <div>
            <h2>Other people to email reports to</h2>
            <p className="small muted" style={{ margin: 0 }}>
              Linked parents and teachers already see everything in their account. Add anyone else (a coach, a tutor
              without an account…) who should get reports by email.
            </p>
          </div>
          {p.partners.map((x, i) => (
            <div key={x.id} className="stack" style={{ borderTop: i ? "1px solid var(--line)" : undefined, paddingTop: i ? 16 : 0 }}>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input type="text" placeholder="Name" value={x.name} onChange={(e) => setPartner(i, { name: e.target.value })} aria-label="Name" />
                <select value={x.role} onChange={(e) => setPartner(i, { role: e.target.value as PartnerRole })} style={{ width: "auto" }} aria-label="Role">
                  {ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
              <input type="email" placeholder="Email address" value={x.email} onChange={(e) => setPartner(i, { email: e.target.value })} aria-label="Email" />
              <div className="row between">
                <label className="check small">
                  <input type="checkbox" checked={x.autoSend} onChange={(e) => setPartner(i, { autoSend: e.target.checked })} />
                  Email automatically after each session{serverEmail === false ? " (needs email set up on the site)" : ""}
                </label>
                <button className="btn sm danger" onClick={() => set({ partners: p.partners.filter((_, k) => k !== i) })}>Remove</button>
              </div>
            </div>
          ))}
          <button className="btn" onClick={() => set({ partners: [...p.partners, { id: uid(), name: "", email: "", role: "Coach", autoSend: true }] })}>
            + Add person
          </button>
        </div>
      )}

      <div className="panel stack">
        <h2>Studying</h2>
        <label className="field">
          <span>Times a missed card must be answered correctly in a row</span>
          <select value={p.requiredCorrect} onChange={(e) => set({ requiredCorrect: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}×</option>)}
          </select>
        </label>
        <label className="field">
          <span>Answer checking</span>
          <select value={p.strictness} onChange={(e) => set({ strictness: e.target.value as Profile["strictness"] })}>
            <option value="lenient">Lenient — accept small typos (still flagged as spelling slips)</option>
            <option value="strict">Strict — spelling must be exact</option>
          </select>
        </label>
        <label className="field">
          <span>Speech language</span>
          <select value={p.speechLang} onChange={(e) => set({ speechLang: e.target.value })}>
            {[
              ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["es-ES", "Spanish (Spain)"], ["es-MX", "Spanish (Mexico)"],
              ["fr-FR", "French"], ["de-DE", "German"], ["it-IT", "Italian"], ["pt-BR", "Portuguese (Brazil)"],
              ["zh-CN", "Chinese (Mandarin)"], ["ja-JP", "Japanese"], ["ko-KR", "Korean"],
            ].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={p.autoSubmitSpeech} onChange={(e) => set({ autoSubmitSpeech: e.target.checked })} />
          Check spoken answers right away (otherwise review the text first)
        </label>
        <label className="check">
          <input type="checkbox" checked={p.readAloud} onChange={(e) => set({ readAloud: e.target.checked })} />
          Read each question aloud
        </label>
      </div>

      <div className="row">
        <span className="small muted">Changes save automatically.</span>
        {saved && <span className="tag good">Saved ✓</span>}
      </div>

      {isStudent && <ClaudeAccess studentId={user.id} studentName={user.name} />}
    </main>
  );
}
