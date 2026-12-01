"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logEvent } from "@/lib/api";
import { reportLink, reportSubject, reportText, type Report } from "@/lib/report";
import type { Me } from "@/lib/api";
import type { Partner, Profile } from "@/lib/types";

/** Linked parent/teacher accounts plus any extra people saved in Settings. */
export function reportRecipients(me: Me | null, profile: Profile): Partner[] {
  const linked: Partner[] = (me?.guardians ?? []).map((g) => ({ id: g.id, name: g.name, email: g.email, role: "Linked account", autoSend: true }));
  const emails = new Set(linked.map((p) => p.email.toLowerCase()));
  return [...linked, ...profile.partners.filter((p) => !emails.has(p.email.toLowerCase()))];
}

type Status = Record<string, "sending" | "sent" | "error">;

export default function SendReport({ report, partners, auto }: { report: Report; partners: Partner[]; auto?: boolean }) {
  const [link, setLink] = useState("");
  const [serverEmail, setServerEmail] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Status>({});
  const [msg, setMsg] = useState("");
  const autoDone = useRef(false);

  useEffect(() => {
    reportLink(report, window.location.origin).then(setLink);
    fetch("/api/send-report").then((r) => r.json()).then((d) => setServerEmail(!!d.enabled)).catch(() => setServerEmail(false));
  }, [report]);

  async function sendServer(ps: Partner[]) {
    const ids = ps.map((p) => p.id);
    setStatus((s) => ({ ...s, ...Object.fromEntries(ids.map((i) => [i, "sending" as const])) }));
    try {
      const res = await fetch("/api/send-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: ps.map((p) => p.email), report, link }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Send failed");
      setStatus((s) => ({ ...s, ...Object.fromEntries(ids.map((i) => [i, "sent" as const])) }));
      logEvent("report_emailed", undefined, { to: ps.map((p) => p.name || p.email), set: report.setTitle });
    } catch (e) {
      setStatus((s) => ({ ...s, ...Object.fromEntries(ids.map((i) => [i, "error" as const])) }));
      setMsg(e instanceof Error ? e.message : "Send failed");
    }
  }

  useEffect(() => {
    if (!auto || autoDone.current || !link || !serverEmail) return;
    const ps = partners.filter((p) => p.autoSend && p.email);
    if (ps.length) {
      autoDone.current = true;
      sendServer(ps);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, link, serverEmail, partners]);

  const mailto = (emails: string[]) =>
    `mailto:${emails.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(reportSubject(report))}&body=${encodeURIComponent(reportText(report, link, 1500))}`;

  async function share() {
    logEvent("report_shared", undefined, { set: report.setTitle });
    const text = reportText(report, link, 1500);
    if (navigator.share) {
      try {
        await navigator.share({ title: reportSubject(report), text });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard.writeText(text);
    setMsg("Report copied — paste it into a text or email.");
  }

  async function copyLink() {
    logEvent("report_link_copied", undefined, { set: report.setTitle });
    await navigator.clipboard.writeText(link);
    setMsg("Link copied.");
  }

  const withEmail = partners.filter((p) => p.email);

  return (
    <div className="panel stack">
      <div>
        <h3>Send results</h3>
        <p className="small muted">
          Linked parents and teachers can already see this session in their account. You can also email it or share a
          read-only link (no account needed).
        </p>
      </div>
      {withEmail.length === 0 ? (
        <div className="notice info small">
          No parent or teacher linked yet. Share your link code from <Link href="/settings">Settings</Link> so they can follow your progress.
        </div>
      ) : (
        <div className="stack">
          {withEmail.map((p) => (
            <div key={p.id} className="row between">
              <div>
                <b>{p.name || p.email}</b> <span className="tag">{p.role}</span>
                <div className="small muted">{p.email}</div>
              </div>
              <div className="row">
                {serverEmail && (
                  <button className="btn sm primary" disabled={status[p.id] === "sending" || status[p.id] === "sent" || !link} onClick={() => sendServer([p])}>
                    {status[p.id] === "sending" ? "Sending…" : status[p.id] === "sent" ? "Sent ✓" : status[p.id] === "error" ? "Retry" : "Email now"}
                  </button>
                )}
                <a className="btn sm" href={link ? mailto([p.email]) : undefined} onClick={() => logEvent("report_emailed", undefined, { to: [p.name || p.email], via: "email app", set: report.setTitle })}>
                  {serverEmail ? "Use my email app" : "Email"}
                </a>
              </div>
            </div>
          ))}
          {withEmail.length > 1 && (
            <a className="btn" href={link ? mailto(withEmail.map((p) => p.email)) : undefined}>Email everyone</a>
          )}
        </div>
      )}
      <div className="row">
        <button className="btn sm" onClick={share} disabled={!link}>Share / text…</button>
        <button className="btn sm" onClick={copyLink} disabled={!link}>Copy report link</button>
        {link && <a className="btn sm" href={link} target="_blank" rel="noreferrer">Preview report</a>}
      </div>
      {msg && <div className="small">{msg}</div>}
      {serverEmail === false && withEmail.length > 0 && (
        <div className="small muted">
          “Email” opens your own email app with the report filled in. (Automatic sending can be switched on by the site owner.)
        </div>
      )}
    </div>
  );
}
