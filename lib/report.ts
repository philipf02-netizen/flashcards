import { analyze, type Insight } from "./analyze.ts";
import type { Card, Session } from "./types";

export type Report = {
  v: 1;
  student: string;
  setTitle: string;
  date: number;
  durationMs: number;
  cardCount: number;
  requiredCorrect: number;
  completed: boolean;
  firstTryAccuracy: number;
  overallAccuracy: number;
  totalAttempts: number;
  typed: number;
  spoken: number;
  insights: Insight[];
  missed: { prompt: string; expected: string; wrongAnswers: string[]; misses: number }[];
};

export function buildReport(session: Session, cards: Card[] = []): Report {
  const a = analyze(session.attempts, cards);
  // A card is finished when its last attempt was right and, if it was ever missed,
  // its last `requiredCorrect` attempts were all right.
  const byCard = new Map<string, boolean[]>();
  for (const x of session.attempts) byCard.set(x.cardId, [...(byCard.get(x.cardId) ?? []), x.result !== "wrong"]);
  const trailingRight = (r: boolean[]) => r.length - 1 - r.lastIndexOf(false);
  const finished = [...byCard.values()].filter((r) =>
    r.includes(false) ? trailingRight(r) >= session.requiredCorrect : r.length > 0
  ).length;
  return {
    v: 1,
    student: session.studentName || "Student",
    setTitle: session.setTitle,
    date: session.startedAt,
    durationMs: (session.finishedAt ?? session.attempts.at(-1)?.at ?? session.startedAt) - session.startedAt,
    cardCount: session.cardCount,
    requiredCorrect: session.requiredCorrect,
    completed: finished >= session.cardCount,
    firstTryAccuracy: a.firstTryAccuracy,
    overallAccuracy: a.overallAccuracy,
    totalAttempts: a.totalAttempts,
    typed: session.attempts.filter((x) => x.method === "typed").length,
    spoken: session.attempts.filter((x) => x.method === "spoken").length,
    insights: a.insights.map((i) => ({ ...i, examples: i.examples.slice(0, 3) })),
    missed: a.cardStats
      .filter((s) => !s.firstTryCorrect)
      .slice(0, 40)
      .map((s) => ({ prompt: s.prompt.slice(0, 120), expected: s.expected.slice(0, 160), wrongAnswers: s.wrongAnswers.slice(0, 3).map((w) => w.slice(0, 80)), misses: s.misses })),
  };
}

// ---------- share-link encoding (report lives entirely in the URL; no server storage) ----------

function toB64Url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64Url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeReport(r: Report): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(r));
  if (typeof CompressionStream !== "undefined") {
    return "z" + toB64Url(await pipe(bytes, new CompressionStream("deflate-raw")));
  }
  return "p" + toB64Url(bytes);
}

export async function decodeReport(s: string): Promise<Report> {
  const body = fromB64Url(s.slice(1));
  const bytes = s[0] === "z" ? await pipe(body, new DecompressionStream("deflate-raw")) : body;
  const r = JSON.parse(new TextDecoder().decode(bytes));
  if (r?.v !== 1) throw new Error("Unknown report format");
  return r as Report;
}

export async function reportLink(r: Report, origin: string) {
  return `${origin}/report#${await encodeReport(r)}`;
}

// ---------- text / html renderings ----------

export const fmtDuration = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m < 1 ? "under a minute" : m === 1 ? "1 minute" : `${m} minutes`;
};
const fmtDate = (t: number) =>
  new Date(t).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function reportSubject(r: Report) {
  return `${r.student} studied “${r.setTitle}” — ${r.firstTryAccuracy}% on first try`;
}

export function reportText(r: Report, link?: string, maxLen = 6000) {
  const lines: string[] = [
    `${r.student} studied "${r.setTitle}" on ${fmtDate(r.date)} for ${fmtDuration(r.durationMs)}.`,
    r.completed
      ? `Finished all ${r.cardCount} cards. Every missed card was retested until answered correctly ${r.requiredCorrect}×.`
      : `Stopped before finishing (${r.cardCount} cards in the set).`,
    "",
    `First-try score: ${r.firstTryAccuracy}%`,
    `Cards missed at first: ${r.missed.length} of ${r.cardCount}`,
    `Total answers given: ${r.totalAttempts} (${r.typed} typed, ${r.spoken} spoken)`,
    "",
  ];
  if (r.insights.length) {
    lines.push("POSSIBLE WEAK SPOTS");
    for (const i of r.insights) {
      lines.push(`• ${i.title}: ${i.detail}`);
      for (const e of i.examples) lines.push(`    - ${e}`);
      lines.push(`  Tip: ${i.tip}`);
    }
  } else {
    lines.push("No pattern in the mistakes — nice work!");
  }
  if (r.missed.length) {
    lines.push("", "MISSED CARDS");
    for (const m of r.missed) {
      lines.push(`• ${m.prompt} → ${m.expected}${m.wrongAnswers.length ? ` (answered: ${m.wrongAnswers.join(", ")})` : ""}`);
    }
  }
  let text = lines.join("\n");
  const tail = link ? `\n\nFull report: ${link}` : "";
  if (text.length + tail.length > maxLen) text = text.slice(0, maxLen - tail.length - 20) + "\n…(see full report)";
  return text + tail;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function reportHtml(r: Report, link?: string) {
  const sev = { high: "#c0392b", medium: "#d68910", low: "#5d6d7e" };
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:600px;color:#1d2433">
<h2 style="margin:0 0 4px">${esc(r.student)} studied “${esc(r.setTitle)}”</h2>
<p style="color:#5d6d7e;margin:0 0 16px">${esc(fmtDate(r.date))} · ${esc(fmtDuration(r.durationMs))} · ${r.completed ? "finished" : "not finished"}</p>
<table style="border-collapse:collapse;margin-bottom:16px"><tr>
<td style="padding:8px 16px;background:#eef2ff;border-radius:8px"><b style="font-size:22px">${r.firstTryAccuracy}%</b><br>first try</td>
<td style="width:8px"></td>
<td style="padding:8px 16px;background:#fef3f2;border-radius:8px"><b style="font-size:22px">${r.missed.length}/${r.cardCount}</b><br>missed at first</td>
<td style="width:8px"></td>
<td style="padding:8px 16px;background:#f0fdf4;border-radius:8px"><b style="font-size:22px">${r.totalAttempts}</b><br>answers</td>
</tr></table>
<p>Missed cards were retested until answered correctly <b>${r.requiredCorrect}×</b>.</p>
<h3>Possible weak spots</h3>
${
  r.insights.length
    ? r.insights
        .map(
          (i) => `<div style="border-left:4px solid ${sev[i.severity]};padding:4px 12px;margin:0 0 12px">
<b>${esc(i.title)}</b><br>${esc(i.detail)}
${i.examples.length ? `<ul style="margin:4px 0">${i.examples.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
<i style="color:#5d6d7e">Tip: ${esc(i.tip)}</i></div>`
        )
        .join("")
    : "<p>No pattern in the mistakes — nice work!</p>"
}
${
  r.missed.length
    ? `<h3>Missed cards</h3><ul>${r.missed
        .map((m) => `<li><b>${esc(m.prompt)}</b> → ${esc(m.expected)}${m.wrongAnswers.length ? ` <span style="color:#c0392b">(answered: ${esc(m.wrongAnswers.join(", "))})</span>` : ""}</li>`)
        .join("")}</ul>`
    : ""
}
${link ? `<p><a href="${esc(link)}">Open the full report</a></p>` : ""}
</div>`;
}
