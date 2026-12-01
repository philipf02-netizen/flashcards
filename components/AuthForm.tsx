"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/components/MeProvider";
import { login, signup } from "@/lib/api";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const { reload } = useMe();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"student" | "guardian">("student");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") await signup({ name, email, password, role });
      else await login({ email, password });
      await reload();
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap narrow">
      <form className="panel stack" onSubmit={submit} style={{ maxWidth: 440, margin: "40px auto" }}>
        <h1>{mode === "signup" ? "Create an account" : "Log in"}</h1>
        {mode === "signup" && (
          <>
            <div className="field">
              <span style={{ display: "block", fontWeight: 600, fontSize: ".9rem", marginBottom: 4 }}>I am a…</span>
              <div className="row">
                <label className="check"><input type="radio" checked={role === "student"} onChange={() => setRole("student")} /> Student</label>
                <label className="check"><input type="radio" checked={role === "guardian"} onChange={() => setRole("guardian")} /> Parent or teacher</label>
              </div>
            </div>
            <label className="field">
              <span>{role === "student" ? "Student’s name" : "Your name"}</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </label>
          </>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="field">
          <span>Password{mode === "signup" ? " (at least 8 characters)" : ""}</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--panel)", color: "var(--ink)", font: "inherit" }}
          />
        </label>
        {error && <div className="notice small">{error}</div>}
        <button className="btn primary big" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}</button>
        <div className="small muted">
          {mode === "signup" ? (
            <>Already have an account? <Link href="/login">Log in</Link></>
          ) : (
            <>New here? <Link href="/signup">Create an account</Link></>
          )}
        </div>
      </form>
    </main>
  );
}
