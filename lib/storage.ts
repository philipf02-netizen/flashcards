import type { CardSet, Profile, Session } from "./types";

const KEY_SETS = "fc.sets.v1";
const KEY_SESSIONS = "fc.sessions.v1";
const KEY_PROFILE = "fc.profile.v1";

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    alert("Could not save — your browser storage may be full or blocked.");
    throw e;
  }
}

export const defaultProfile: Profile = {
  studentName: "",
  partners: [],
  requiredCorrect: 3,
  strictness: "lenient",
  speechLang: "en-US",
  autoSubmitSpeech: true,
  readAloud: false,
};

export function getProfile(): Profile {
  return { ...defaultProfile, ...read<Partial<Profile>>(KEY_PROFILE, {}) };
}
export function saveProfile(p: Profile) {
  write(KEY_PROFILE, p);
}

export function getSets(): CardSet[] {
  return read<CardSet[]>(KEY_SETS, []).sort((a, b) => b.updatedAt - a.updatedAt);
}
export function getSet(id: string): CardSet | undefined {
  return getSets().find((s) => s.id === id);
}
export function saveSet(set: CardSet) {
  const sets = read<CardSet[]>(KEY_SETS, []).filter((s) => s.id !== set.id);
  sets.push({ ...set, updatedAt: Date.now() });
  write(KEY_SETS, sets);
}
export function deleteSet(id: string) {
  write(KEY_SETS, read<CardSet[]>(KEY_SETS, []).filter((s) => s.id !== id));
  write(KEY_SESSIONS, read<Session[]>(KEY_SESSIONS, []).filter((s) => s.setId !== id));
}

export function getSessions(setId?: string): Session[] {
  const all = read<Session[]>(KEY_SESSIONS, []);
  return (setId ? all.filter((s) => s.setId === setId) : all).sort(
    (a, b) => b.startedAt - a.startedAt
  );
}
export function getSession(id: string): Session | undefined {
  return read<Session[]>(KEY_SESSIONS, []).find((s) => s.id === id);
}
export function saveSession(session: Session) {
  const all = read<Session[]>(KEY_SESSIONS, []).filter((s) => s.id !== session.id);
  all.push(session);
  // keep storage bounded
  all.sort((a, b) => b.startedAt - a.startedAt);
  write(KEY_SESSIONS, all.slice(0, 300));
}

/** Full backup of everything, for moving to another device. */
export function exportAll() {
  return {
    app: "flashcards",
    version: 1,
    exportedAt: Date.now(),
    sets: read<CardSet[]>(KEY_SETS, []),
    sessions: read<Session[]>(KEY_SESSIONS, []),
    profile: getProfile(),
  };
}
export function importAll(data: ReturnType<typeof exportAll>) {
  if (!data || data.app !== "flashcards") throw new Error("Not a flashcards backup file");
  const sets = read<CardSet[]>(KEY_SETS, []);
  const ids = new Set(sets.map((s) => s.id));
  for (const s of data.sets ?? []) if (!ids.has(s.id)) sets.push(s);
  write(KEY_SETS, sets);
  const sessions = read<Session[]>(KEY_SESSIONS, []);
  const sids = new Set(sessions.map((s) => s.id));
  for (const s of data.sessions ?? []) if (!sids.has(s.id)) sessions.push(s);
  write(KEY_SESSIONS, sessions);
  if (data.profile && !getProfile().studentName) saveProfile(data.profile);
}
