import { NextResponse } from "next/server";
import { buildLedger, getStore, SAMPLE_WORKSPACE_ID } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/scorecard?workspaceId= — review scorecard (Slice 6):
 * prediction-vs-reality aggregates (north star = median actual
 * retention trending up) plus per-clip rows. Honest numbers only —
 * nulls stay null until real results land.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const workspaceId = url.searchParams.get("workspaceId") ?? SAMPLE_WORKSPACE_ID;
  const store = getStore();
  const { rows, stats } = buildLedger(store, workspaceId);

  return NextResponse.json({
    workspaceId,
    stats,
    rows: rows.map((r) => ({
      clipId: r.clip.id,
      title: r.clip.title,
      status: r.clip.status,
      episodeTitle: r.episodeTitle,
      predictedRank: r.predictedRank,
      predictedScore: r.clip.predictedScore,
      predictedRetentionPct: r.clip.predictedRetentionPct,
      actualRetentionPct: r.latestSnapshot?.retentionPct ?? null,
      retentionDelta: r.retentionDelta,
      snapshotCount: r.snapshotCount,
      postedAt: r.post?.publishedAt ?? null,
    })),
  });
}
