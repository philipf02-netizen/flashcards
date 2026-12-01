"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getMe, logout, type Me } from "@/lib/api";
import { defaultProfile } from "@/lib/prefs";
import type { Profile } from "@/lib/types";

type Ctx = { me: Me | null; profile: Profile; reload: () => Promise<void> };
const MeContext = createContext<Ctx>({ me: null, profile: defaultProfile, reload: async () => {} });

export function useMe() {
  return useContext(MeContext);
}

export function MeProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(async () => {
    try {
      setMe(await getMe());
    } catch {
      setMe({ dbConfigured: false, user: null });
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  const profile: Profile = { ...defaultProfile, ...(me?.prefs ?? {}), studentName: me?.user?.name ?? "" };
  return <MeContext.Provider value={{ me, profile, reload }}>{children}</MeContext.Provider>;
}

export function NavUser() {
  const { me, reload } = useMe();
  const router = useRouter();
  if (!me?.user) return <Link href="/login" className="link">Log in</Link>;
  return (
    <>
      <Link href="/settings" className="link">Settings</Link>
      <button
        className="btn sm"
        onClick={async () => {
          await logout();
          await reload();
          router.push("/login");
        }}
      >
        Log out
      </button>
    </>
  );
}

const PUBLIC = ["/login", "/signup", "/report"];

/** Shows a login prompt instead of the page when nobody is signed in. */
export function Gate({ children }: { children: React.ReactNode }) {
  const { me } = useMe();
  const path = usePathname();
  if (PUBLIC.some((p) => path.startsWith(p))) return <>{children}</>;
  if (!me) return <main className="wrap muted">Loading…</main>;
  if (!me.dbConfigured)
    return (
      <main className="wrap narrow">
        <div className="notice">
          <b>The database isn’t connected yet.</b> In Vercel, open this project → <b>Storage</b> → create a{" "}
          <b>Neon (Postgres)</b> database and connect it to the project, then redeploy.
        </div>
      </main>
    );
  if (!me.user)
    return (
      <main className="wrap narrow stack" style={{ textAlign: "center", paddingTop: 60 }}>
        <h1>Flashcards that hold you accountable</h1>
        <p className="muted">
          Study by typing or speaking. Missed cards come back until you get them right three times. Parents and
          teachers see progress and weak spots from any device.
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn primary big" href="/signup">Create an account</Link>
          <Link className="btn big" href="/login">Log in</Link>
        </div>
      </main>
    );
  return <>{children}</>;
}
