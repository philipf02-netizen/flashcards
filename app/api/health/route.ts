import { NextResponse } from "next/server";
import { dbConfigured, q } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!dbConfigured) return NextResponse.json({ db: "not configured" }, { status: 503 });
  try {
    await q("SELECT 1");
    return NextResponse.json({ db: "ok" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ db: "error" }, { status: 500 });
  }
}
