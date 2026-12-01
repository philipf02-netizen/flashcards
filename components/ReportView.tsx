"use client";
import type { Insight } from "@/lib/analyze";
import { fmtDuration, type Report } from "@/lib/report";

export function InsightList({ insights, empty }: { insights: Insight[]; empty?: string }) {
  if (!insights.length)
    return <p className="muted">{empty ?? "No pattern in the mistakes — nice work!"}</p>;
  return (
    <div className="stack">
      {insights.map((i) => (
        <div key={i.id} className={`insight ${i.severity}`}>
          <div className="row between">
            <b>{i.title}</b>
            <span className={`tag ${i.severity === "high" ? "bad" : i.severity === "medium" ? "warn" : ""}`}>
              {i.severity === "high" ? "Focus here" : i.severity === "medium" ? "Worth a look" : "Minor"}
            </span>
          </div>
          <div>{i.detail}</div>
          {i.examples.length > 0 && (
            <ul className="small">
              {i.examples.map((e, k) => <li key={k}>{e}</li>)}
            </ul>
          )}
          <div className="small muted">💡 {i.tip}</div>
        </div>
      ))}
    </div>
  );
}

export default function ReportView({ r }: { r: Report }) {
  return (
    <div className="stack">
      <div>
        <h2>
          {r.student} studied “{r.setTitle}”
        </h2>
        <div className="muted small">
          {new Date(r.date).toLocaleString()} · {fmtDuration(r.durationMs)} ·{" "}
          {r.completed ? "finished every card" : "did not finish"}
        </div>
      </div>
      <div className="row">
        <div className="stat"><b>{r.firstTryAccuracy}%</b>right on first try</div>
        <div className="stat"><b>{r.missed.length}/{r.cardCount}</b>missed at first</div>
        <div className="stat"><b>{r.totalAttempts}</b>answers ({r.typed} typed, {r.spoken} spoken)</div>
      </div>
      <p className="small muted">
        Every missed card was retested until it was answered correctly {r.requiredCorrect}×.
      </p>
      <div>
        <h3>Possible weak spots</h3>
        <InsightList insights={r.insights} />
      </div>
      {r.missed.length > 0 && (
        <div>
          <h3>Missed cards</h3>
          <table className="cards">
            <thead>
              <tr><th>Prompt</th><th>Correct answer</th><th>Wrong answers given</th></tr>
            </thead>
            <tbody>
              {r.missed.map((m, i) => (
                <tr key={i}>
                  <td>{m.prompt}</td>
                  <td>{m.expected}</td>
                  <td className="small" style={{ color: "var(--bad)" }}>
                    {m.wrongAnswers.join(", ") || "(left blank)"}
                    {m.misses > 1 && <span className="muted"> · missed {m.misses}×</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
