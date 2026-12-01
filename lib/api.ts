import type { AppUser, Card, CardSet, LinkedPerson, Profile, Session } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || "Request failed");
  return data as T;
}

export type Me = {
  dbConfigured: boolean;
  user: AppUser | null;
  prefs?: Partial<Profile>;
  students?: LinkedPerson[];
  guardians?: LinkedPerson[];
};

export const getMe = () => api<Me>("/api/me");
export const signup = (b: { name: string; email: string; password: string; role: "student" | "guardian" }) =>
  api("/api/auth/signup", { method: "POST", json: b });
export const login = (b: { email: string; password: string }) => api("/api/auth/login", { method: "POST", json: b });
export const logout = () => api("/api/auth/logout", { method: "POST", json: {} });
export const updateMe = (b: { name?: string; prefs?: Partial<Profile> }) => api("/api/me", { method: "PATCH", json: b });

export const linkStudent = (code: string) =>
  api<{ student: { id: string; name: string } }>("/api/links", { method: "POST", json: { code } });
export const unlink = (id: string) => api(`/api/links?id=${encodeURIComponent(id)}`, { method: "DELETE" });

export const listSets = (student?: string) =>
  api<{ sets: CardSet[] }>(`/api/sets${student ? `?student=${encodeURIComponent(student)}` : ""}`).then((d) => d.sets);
export const getSet = (id: string) => api<{ set: CardSet }>(`/api/sets/${encodeURIComponent(id)}`).then((d) => d.set);
export const createSet = (b: { studentId?: string; title: string; description?: string; cards: Card[] }) =>
  api<{ set: CardSet }>("/api/sets", { method: "POST", json: b }).then((d) => d.set);
export const updateSet = (id: string, b: { title: string; description?: string; cards: Card[] }) =>
  api(`/api/sets/${encodeURIComponent(id)}`, { method: "PUT", json: b });
export const deleteSet = (id: string) => api(`/api/sets/${encodeURIComponent(id)}`, { method: "DELETE" });

export const listSessions = (opts: { student?: string; set?: string } = {}) => {
  const sp = new URLSearchParams();
  if (opts.student) sp.set("student", opts.student);
  if (opts.set) sp.set("set", opts.set);
  return api<{ sessions: Session[] }>(`/api/sessions?${sp}`).then((d) => d.sessions);
};
export const getSession = (id: string) => api<{ session: Session; cards: Card[] }>(`/api/sessions/${encodeURIComponent(id)}`);

/** Saves sessions in order; a failed save is retried with the next one. */
let chain: Promise<unknown> = Promise.resolve();
let pending: Session | null = null;
export function saveSession(s: Session): Promise<void> {
  pending = s;
  const p = chain.then(async () => {
    const latest = pending;
    if (!latest) return;
    pending = null;
    try {
      await api("/api/sessions", { method: "PUT", json: { session: latest } });
    } catch (e) {
      if (!pending) pending = latest; // try again with the next save
      throw e;
    }
  });
  chain = p.catch(() => undefined);
  return p;
}

export type ApiKeyInfo = { id: string; label: string; canWrite: boolean; createdAt: string; lastUsedAt: string | null };
export const listKeys = (student: string) =>
  api<{ keys: ApiKeyInfo[] }>(`/api/keys?student=${encodeURIComponent(student)}`).then((d) => d.keys);
export const createKey = (b: { studentId: string; label: string; canWrite: boolean }) =>
  api<{ key: string }>("/api/keys", { method: "POST", json: b }).then((d) => d.key);
export const deleteKey = (id: string) => api(`/api/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });

export const importLocal = (b: { sets: CardSet[]; sessions: Session[] }) =>
  api<{ sets: number; sessions: number }>("/api/import", { method: "POST", json: b });

/** Records something the student did. Uses keepalive so it still sends when the page is closing. */
export function logEvent(type: string, setId?: string, detail?: Record<string, unknown>) {
  try {
    fetch("/api/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, setId, detail }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* ignore */
  }
}

export type ActivityItem = { type: string; setId: string | null; setTitle: string | null; byName: string; detail: Record<string, unknown>; at: string };
export const listActivity = (student: string) =>
  api<{ activity: ActivityItem[] }>(`/api/activity?student=${encodeURIComponent(student)}`).then((d) => d.activity);

export type CoachNote = { id: string; setId: string | null; title: string; body: string; reviewedThrough: string | null; practiceSetId: string | null; createdAt: string };
export const listNotes = (student: string) =>
  api<{ notes: CoachNote[] }>(`/api/notes?student=${encodeURIComponent(student)}`).then((d) => d.notes);
