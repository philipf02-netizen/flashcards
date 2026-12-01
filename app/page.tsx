"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { parseCards } from "@/lib/parse";
import { SAMPLE_TEXT, SAMPLE_TITLE } from "@/lib/sample";
import { exportAll, getSessions, getSets, importAll, saveSet, uid } from "@/lib/storage";
import type { CardSet, Session } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const [sets, setSets] = useState<CardSet[] | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setSets(getSets());
    setSessions(getSessions());
  };
  useEffect(load, []);

  function addSample() {
    const now = Date.now();
    const set: CardSet = {
      id: uid(),
      title: SAMPLE_TITLE,
      description: "Try it out: a few capitals, rivers and times tables.",
      cards: parseCards(SAMPLE_TEXT).map((r) => ({ id: uid(), ...r })),
      createdAt: now,
      updatedAt: now,
    };
    saveSet(set);
    router.push(`/sets/${set.id}`);
  }

  function backup() {
    const blob = new Blob([JSON.stringify(exportAll(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `flashcards-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  async function restore(f: File) {
    try {
      importAll(JSON.parse(await f.text()));
      load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not read that file");
    }
  }

  if (!sets) return <main className="wrap" />;

  const lastBySet = new Map<string, Session>();
  for (const s of sessions) if (!lastBySet.has(s.setId)) lastBySet.set(s.setId, s);

  return (
    <main className="wrap stack">
      <div className="row between">
        <div>
          <h1>My flashcard sets</h1>
          <div className="muted">Study by typing or speaking. Missed cards come back until you get them right.</div>
        </div>
        <Link className="btn primary" href="/sets/new">+ New set</Link>
      </div>

      {sets.length === 0 ? (
        <div className="panel stack" style={{ textAlign: "center", padding: 40 }}>
          <h2>No sets yet</h2>
          <p className="muted">Paste or upload your terms and definitions — or try a sample set.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link className="btn primary big" href="/sets/new">Create a set</Link>
            <button className="btn big" onClick={addSample}>Try a sample set</button>
          </div>
        </div>
      ) : (
        <div className="grid">
          {sets.map((s) => {
            const last = lastBySet.get(s.id);
            return (
              <Link key={s.id} href={`/sets/${s.id}`} className="panel setcard">
                <h3>{s.title}</h3>
                <div className="muted small">{s.cards.length} cards</div>
                {last && (
                  <div className="small" style={{ marginTop: 8 }}>
                    Last studied {new Date(last.startedAt).toLocaleDateString()}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <div className="row small muted" style={{ marginTop: 32 }}>
        <span>Your sets are saved in this browser.</span>
        <button className="btn sm" onClick={backup}>Download backup</button>
        <button className="btn sm" onClick={() => fileRef.current?.click()}>Restore backup</button>
        {sets.length > 0 && <button className="btn sm" onClick={addSample}>Add sample set</button>}
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
      </div>
    </main>
  );
}
