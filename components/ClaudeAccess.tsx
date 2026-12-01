"use client";
import { useEffect, useState } from "react";
import { createKey, deleteKey, listKeys, type ApiKeyInfo } from "@/lib/api";

/** Lets a parent/teacher (or student) give Claude a key to read progress and add practice sets. */
export default function ClaudeAccess({ studentId, studentName }: { studentId: string; studentName: string }) {
  const [keys, setKeys] = useState<ApiKeyInfo[]>([]);
  const [newKey, setNewKey] = useState("");
  const [canWrite, setCanWrite] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = () => listKeys(studentId).then(setKeys).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  async function create() {
    setError("");
    try {
      setNewKey(await createKey({ studentId, label: "Claude", canWrite }));
      setCopied(false);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const instructions = `Flashcards progress API for ${studentName}
Base URL: ${origin}/api/v1
Key: ${newKey}

GET  /api/v1/summary          weak spots, weak cards and trends for every set (?set=<id>, ?days=30)
GET  /api/v1/sets             all sets with cards
GET  /api/v1/sessions         raw study sessions with every answer (?set=<id>&limit=20)
POST /api/v1/sets             add a practice set: {"title":"...","cards":[{"term":"...","definition":"...","category":"..."}]}
Send the key as:  Authorization: Bearer <key>`;

  return (
    <section className="panel stack">
      <div>
        <h2>Let Claude see {studentName}’s progress</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Create a key and give it to Claude. Claude can then pull {studentName}’s weak spots when you ask for help and
          — if you allow it — add practice sets aimed at those weak spots. You can delete a key at any time.
        </p>
      </div>
      {keys.length > 0 && (
        <table className="cards small">
          <thead><tr><th>Key</th><th>Access</th><th>Created</th><th>Last used</th><th /></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id}>
                <td>{k.label}</td>
                <td>{k.canWrite ? "Read + add sets" : "Read only"}</td>
                <td>{new Date(k.createdAt).toLocaleDateString()}</td>
                <td>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "never"}</td>
                <td><button className="btn sm danger" onClick={() => deleteKey(k.id).then(load)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {newKey ? (
        <div className="notice info stack small">
          <b>Copy this now — it won’t be shown again.</b>
          <textarea readOnly value={instructions} style={{ minHeight: 200 }} />
          <div className="row">
            <button
              className="btn sm primary"
              onClick={async () => {
                await navigator.clipboard.writeText(instructions);
                setCopied(true);
              }}
            >
              {copied ? "Copied ✓" : "Copy for Claude"}
            </button>
            <button className="btn sm" onClick={() => setNewKey("")}>Done</button>
          </div>
        </div>
      ) : (
        <div className="row">
          <label className="check small">
            <input type="checkbox" checked={canWrite} onChange={(e) => setCanWrite(e.target.checked)} />
            Allow Claude to add practice sets
          </label>
          <button className="btn" onClick={create}>Create key for Claude</button>
        </div>
      )}
      {error && <div className="notice small">{error}</div>}
    </section>
  );
}
