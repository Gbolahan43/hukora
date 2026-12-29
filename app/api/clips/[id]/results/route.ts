import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toNum, toStr } from "@/lib/server-http";
import type { PerformanceSnapshot } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/clips/:id/results — append a manual performance snapshot (F7.2).
 * Append-only: earlier snapshots are never overwritten; the ledger keeps
 * the full history and reads the latest.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");

  const post = store.posts
    .filter((p) => p.clipId === clip.id)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  if (!post) {
    return jsonError("Mark the clip as posted before recording results.", 409, "not_posted");
  }

  const snapshot: PerformanceSnapshot = {
    id: newId("snap"),
    postId: post.id,
    clipId: clip.id,
    workspaceId: clip.workspaceId,
    capturedAt: nowIso(),
    source: "manual",
    views: toNum(body.views),
    avgViewDurationSec: toNum(body.avgViewDurationSec),
    retentionPct: toNum(body.retentionPct),
    likes: toNum(body.likes),
    commentsCount: toNum(body.commentsCount),
    shares: toNum(body.shares),
    subsGained: toNum(body.subsGained),
    note: toStr(body.note) ?? undefined,
  };
  if (
    snapshot.views === null &&
    snapshot.retentionPct === null &&
    snapshot.avgViewDurationSec === null
  ) {
    return jsonError("Provide at least one of views / retentionPct / avgViewDurationSec.");
  }
  store.snapshots.push(snapshot);

  logAudit(
    store,
    clip.workspaceId,
    "operator",
    "results.recorded",
    "clip",
    clip.id,
    `Results recorded for “${clip.title}” — views ${snapshot.views ?? "—"}, retention ${snapshot.retentionPct ?? "—"}% (predicted ${clip.predictedRetentionPct}%).`,
  );
  saveStore();

  return NextResponse.json({ snapshot }, { status: 201 });
}
