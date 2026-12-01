"use client";
import { useEffect, useState } from "react";
import { getProfile, saveProfile, uid } from "@/lib/storage";
import type { Partner, PartnerRole, Profile } from "@/lib/types";

const ROLES: PartnerRole[] = ["Parent", "Teacher", "Tutor", "Coach", "Other"];

export default function Settings() {
  const [p, setP] = useState<Profile | null>(null);
  const [saved, setSaved] = useState(false);
  const [serverEmail, setServerEmail] = useState<boolean | null>(null);

  useEffect(() => {
    setP(getProfile());
    fetch("/api/send-report").then((r) => r.json()).then((d) => setServerEmail(!!d.enabled)).catch(() => setServerEmail(false));
  }, []);

  if (!p) return <main className="wrap" />;

  const set = (patch: Partial<Profile>) => {
    setP({ ...p, ...patch });
    setSaved(false);
  };
  const setPartner = (i: number, patch: Partial<Partner>) =>
    set({ partners: p.partners.map((x, k) => (k === i ? { ...x, ...patch } : x)) });

  function save() {
    saveProfile({ ...p!, partners: p!.partners.filter((x) => x.email.trim() || x.name.trim()) });
    setSaved(true);
  }

  return (
    <main className="wrap narrow stack">
      <h1>Settings</h1>

      <div className="panel stack">
        <h2>Student</h2>
        <label className="field">
          <span>Student’s name (shown on reports)</span>
          <input type="text" value={p.studentName} onChange={(e) => set({ studentName: e.target.value })} />
        </label>
      </div>

      <div className="panel stack">
        <div>
          <h2>Accountability partners</h2>
          <p className="small muted" style={{ margin: 0 }}>
            A parent, teacher or anyone else who should see results. After each session the student can send them a
            report with the score, missed cards and possible weak spots.
          </p>
        </div>
        {p.partners.map((x, i) => (
          <div key={x.id} className="stack" style={{ borderTop: i ? "1px solid var(--line)" : undefined, paddingTop: i ? 16 : 0 }}>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input type="text" placeholder="Name" value={x.name} onChange={(e) => setPartner(i, { name: e.target.value })} aria-label="Partner name" />
              <select value={x.role} onChange={(e) => setPartner(i, { role: e.target.value as PartnerRole })} style={{ width: "auto" }} aria-label="Role">
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
            <input type="email" placeholder="Email address" value={x.email} onChange={(e) => setPartner(i, { email: e.target.value })} aria-label="Partner email" />
            <div className="row between">
              <label className="check small">
                <input type="checkbox" checked={x.autoSend} onChange={(e) => setPartner(i, { autoSend: e.target.checked })} />
                Email automatically when a session finishes{serverEmail === false ? " (needs email set up — see below)" : ""}
              </label>
              <button className="btn sm danger" onClick={() => set({ partners: p.partners.filter((_, k) => k !== i) })}>Remove</button>
            </div>
          </div>
        ))}
        <button className="btn" onClick={() => set({ partners: [...p.partners, { id: uid(), name: "", email: "", role: "Parent", autoSend: true }] })}>
          + Add person
        </button>
        {serverEmail === false && (
          <div className="small muted">
            Automatic email isn’t switched on for this site yet, so reports go out through your own email app or a share link.
          </div>
        )}
        {serverEmail && <div className="small"><span className="tag good">Automatic email is on</span></div>}
      </div>

      <div className="panel stack">
        <h2>Studying</h2>
        <label className="field">
          <span>Times a missed card must be answered correctly</span>
          <select value={p.requiredCorrect} onChange={(e) => set({ requiredCorrect: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}×</option>)}
          </select>
        </label>
        <label className="field">
          <span>Answer checking</span>
          <select value={p.strictness} onChange={(e) => set({ strictness: e.target.value as Profile["strictness"] })}>
            <option value="lenient">Lenient — accept small typos (they’re still flagged as spelling slips)</option>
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
        <button className="btn primary big" onClick={save}>Save settings</button>
        {saved && <span className="tag good">Saved ✓</span>}
      </div>
    </main>
  );
}
