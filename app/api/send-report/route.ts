import { NextResponse } from "next/server";
import { reportHtml, reportSubject, reportText, type Report } from "@/lib/report";

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const recent = new Map<string, number[]>();

export async function GET() {
  return NextResponse.json({ enabled: !!process.env.RESEND_API_KEY });
}

export async function POST(req: Request) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return NextResponse.json({ error: "Email sending is not set up on this site." }, { status: 501 });

  // Basic per-IP rate limit (best effort on serverless): 10 sends / 10 minutes.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (times.length >= 10) return NextResponse.json({ error: "Too many reports sent. Try again later." }, { status: 429 });
  times.push(now);
  recent.set(ip, times);

  let body: { to?: unknown; report?: Report; link?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const to = Array.isArray(body.to) ? body.to.filter((e): e is string => typeof e === "string" && EMAIL.test(e)) : [];
  if (!to.length || to.length > 5) return NextResponse.json({ error: "Provide 1–5 valid email addresses." }, { status: 400 });
  const r = body.report;
  if (!r || r.v !== 1 || typeof r.setTitle !== "string") return NextResponse.json({ error: "Invalid report" }, { status: 400 });

  // Only allow links back to this site.
  const origin = new URL(req.url).origin;
  const link = typeof body.link === "string" && body.link.startsWith(origin + "/report#") ? body.link : undefined;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.REPORT_FROM_EMAIL || "Flashcards <onboarding@resend.dev>",
      to,
      subject: reportSubject(r).slice(0, 150),
      html: reportHtml(r, link),
      text: reportText(r, link, 20000),
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error("Resend error", res.status, detail);
    return NextResponse.json({ error: "The email service rejected the message." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
