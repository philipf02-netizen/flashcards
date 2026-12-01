import type { CardSet, Session } from "./types";

/**
 * Before accounts existed, sets and history were stored only in the browser.
 * These helpers find that data so it can be moved into the student's account.
 */
const KEY_SETS = "fc.sets.v1";
const KEY_SESSIONS = "fc.sessions.v1";
const KEY_IMPORTED = "fc.imported.v1";

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function localData(): { sets: CardSet[]; sessions: Session[] } | null {
  if (read<boolean>(KEY_IMPORTED, false)) return null;
  const sets = read<CardSet[]>(KEY_SETS, []);
  return sets.length ? { sets, sessions: read<Session[]>(KEY_SESSIONS, []) } : null;
}

export function markImported() {
  try {
    window.localStorage.setItem(KEY_IMPORTED, "true");
  } catch {
    /* ignore */
  }
}
