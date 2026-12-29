import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";
import { extractYouTubeId } from "@/lib/youtube";
import type { PerformanceSnapshot } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/clips/:id/results/youtube — pull latest stats from the YouTube
 * Data API v3 (views/likes/comments). Retention curve + avg view duration
 * need YouTube Analytics OAuth, which lands with channel connect; until
 * then those fields stay null and the snapshot says so.
 * Returns 501 with setup guidance when no API key is configured.
 */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");

  const post = store.posts
    .filter((p) => p.clipId === clip.id)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  if (!post) return jsonError("Mark the clip as posted before pulling results.", 409, "not_posted");

  const videoId =
    (post.externalPostId && /^[\w-]{11}$/.test(post.externalPostId) ? post.externalPostId : null) ??
    (post.url ? extractYouTubeId(post.url) : null);
  if (!videoId) {
    return jsonError(
      "No YouTube video ID on this post. Paste the Shorts URL when marking it posted so results can be pulled.",
      422,
      "missing_video_id",
    );
  }

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return NextResponse.json(
      {
        error: "youtube_not_connected",
        message:
          "YouTube API pull isn't connected yet. Set YOUTUBE_API_KEY (YouTube Data API v3) on the server — or record results manually below; the ledger accepts both.",
        videoId,
      },
      { status: 501 },
    );
  }

  let stats: { viewCount?: string; likeCount?: string; commentCount?: string } | undefined;
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${videoId}&key=${key}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return jsonError(`YouTube API responded ${res.status}. Check the key/quota and try again.`, 502, "youtube_error");
    }
    const data = (await res.json()) as { items?: { statistics?: typeof stats }[] };
    stats = data.items?.[0]?.statistics;
  } catch {
    return jsonError("Could not reach the YouTube API.", 502, "youtube_error");
  }
  if (!stats) return jsonError("YouTube returned no statistics for this video.", 502, "youtube_error");

  const num = (v?: string) => (v === undefined ? null : Number(v));
  const snapshot: PerformanceSnapshot = {
    id: newId("snap"),
    postId: post.id,
    clipId: clip.id,
    workspaceId: clip.workspaceId,
    capturedAt: nowIso(),
    source: "youtube-api",
    views: num(stats.viewCount),
    avgViewDurationSec: null,
    retentionPct: null,
    likes: num(stats.likeCount),
    commentsCount: num(stats.commentCount),
    shares: null,
    subsGained: null,
    note: "YouTube Data API pull. Retention + avg view duration need Analytics OAuth (channel connect slice).",
  };
  store.snapshots.push(snapshot);
  logAudit(store, clip.workspaceId, "operator", "results.youtube_pulled", "clip", clip.id, `YouTube stats pulled for “${clip.title}” — ${snapshot.views ?? "—"} views.`);
  saveStore();

  return NextResponse.json({ snapshot }, { status: 201 });
}
