import { NextResponse } from "next/server";
import { getStore, SAMPLE_WORKSPACE_ID } from "@/lib/store";
import { buildDigest } from "@/lib/digest";

export const dynamic = "force-dynamic";

/**
 * Weekly digest (Slice 7).
 * GET  /api/digest?workspaceId=&days=7   → deterministic digest preview
 * Email delivery lives at POST /api/digest/email (SES-gated).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const workspaceId = url.searchParams.get("workspaceId") ?? SAMPLE_WORKSPACE_ID;
  const daysRaw = Number(url.searchParams.get("days") ?? 7);
  const days = Math.min(90, Math.max(1, Number.isFinite(daysRaw) ? Math.round(daysRaw) : 7));
  const digest = buildDigest(getStore(), workspaceId, days);
  return NextResponse.json({ digest });
}
