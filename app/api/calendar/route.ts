import { NextResponse } from "next/server";
import { getStore, SAMPLE_WORKSPACE_ID } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/calendar?workspaceId=&days=30 — posting calendar (Slice 6).
 * Returns clips scheduled inside the window plus overdue scheduled
 * clips that still are not posted, so nothing silently slips.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const workspaceId = url.searchParams.get("workspaceId") ?? SAMPLE_WORKSPACE_ID;
  const daysRaw = Number(url.searchParams.get("days") ?? 30);
  const days = Math.min(90, Math.max(1, Number.isFinite(daysRaw) ? Math.round(daysRaw) : 30));

  const store = getStore();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const fromMs = start.getTime();
  const toMs = fromMs + days * 24 * 60 * 60 * 1000;

  const scheduled: (typeof store.clips)[number][] = [];
  const overdue: (typeof store.clips)[number][] = [];
  for (const c of store.clips) {
    if (c.workspaceId !== workspaceId || !c.scheduledAt) continue;
    const t = Date.parse(c.scheduledAt);
    if (Number.isNaN(t)) continue;
    if (c.status !== "posted" && t < fromMs) overdue.push(c);
    else if (t >= fromMs && t < toMs) scheduled.push(c);
  }
  const bySchedule = (a: (typeof store.clips)[number], b: (typeof store.clips)[number]) =>
    String(a.scheduledAt).localeCompare(String(b.scheduledAt));
  scheduled.sort(bySchedule);
  overdue.sort(bySchedule);

  const shape = (c: (typeof store.clips)[number]) => ({
    clipId: c.id,
    title: c.title,
    status: c.status,
    scheduledAt: c.scheduledAt,
    episodeId: c.videoId,
    predictedScore: c.predictedScore,
    predictedRetentionPct: c.predictedRetentionPct,
    posterFile: c.posterFile ?? null,
  });

  return NextResponse.json({
    workspaceId,
    from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(),
    scheduled: scheduled.map(shape),
    overdue: overdue.map(shape),
  });
}
