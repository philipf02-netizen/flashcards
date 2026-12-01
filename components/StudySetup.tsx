"use client";
import { useEffect, useState } from "react";
import { getSet, listSessions } from "@/lib/api";
import type { CardSet, Direction, Session } from "@/lib/types";

export function useSetWithHistory(id: string) {
  const [set, setSet] = useState<CardSet | null | undefined>(undefined);
  const [sessions, setSessions] = useState<Session[]>([]);
  useEffect(() => {
    getSet(id)
      .then(async (s) => {
        setSet(s);
        setSessions(await listSessions({ student: s.ownerId, set: s.id }).catch(() => []));
      })
      .catch(() => setSet(null));
  }, [id]);
  return { set, sessions };
}

export function missedCardIds(sessions: Session[]) {
  const ids = new Set<string>();
  for (const s of sessions) for (const a of s.attempts) if (a.result === "wrong") ids.add(a.cardId);
  return ids;
}

export function DirectionPicker({ value, onChange }: { value: Direction; onChange: (d: Direction) => void }) {
  const opts: [Direction, string][] = [
    ["definition", "Write the definition"],
    ["term", "Write the term"],
    ["both", "Mix both"],
  ];
  return (
    <div className="field">
      <span style={{ display: "block", fontWeight: 600, fontSize: ".9rem", marginBottom: 4 }}>Answer with</span>
      <div className="seg" role="radiogroup">
        {opts.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
      <div className="small muted" style={{ marginTop: 4 }}>
        {value === "definition" && "You see the term and answer with its definition."}
        {value === "term" && "You see the definition and answer with the term."}
        {value === "both" && "Each question randomly asks one way or the other."}
      </div>
    </div>
  );
}

export function RequiredPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <label className="field">
      <span>A missed card must be answered correctly this many times in a row</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}×</option>)}
      </select>
    </label>
  );
}
