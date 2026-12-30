import { describe, expect, it } from "vitest";
import { buildDigest } from "../lib/digest";
import type { ClipRecord, PerformanceSnapshot, PlatformPost, TrendRecord } from "../lib/ledger-types";
import type { Store } from "../lib/store";

const WS = "ws-test";
const OTHER_WS = "ws-other";
const now = Date.now();
const iso = (days: number) => new Date(now + days * 86_400_000).toISOString();

function clip(
  id: string,
  predictedRetentionPct: number,
  status: ClipRecord["status"],
  workspaceId = WS,
): ClipRecord {
  return {
    id,
    videoId: `ep-${id}`,
    workspaceId,
    title: `Clip ${id}`,
    startSec: 0,
    endSec: 30,
    durationSec: 30,
    topicTags: [],
    predictedScore: 70,
    predictedRetentionPct,
    scoreReasons: [],
    framingMode: "face-track-crop",
    status,
    createdBy: "operator",
    createdAt: iso(-10),
  };
}

function snapshot(clipId: string, retentionPct: number): PerformanceSnapshot {
  return {
    id: `snap-${clipId}`,
    postId: `post-${clipId}`,
    clipId,
    workspaceId: WS,
    capturedAt: iso(-1),
    source: "manual",
    views: 1000,
    avgViewDurationSec: 18,
    retentionPct,
    likes: 50,
    commentsCount: 4,
    shares: 2,
    subsGained: 1,
  };
}

function post(clipId: string, publishedAt: string): PlatformPost {
  return {
    id: `post-${clipId}`,
    clipId,
    platform: "youtube-shorts",
    publishedAt,
    title: `Clip ${clipId}`,
  };
}

const trend: TrendRecord = {
  id: "trend-1",
  workspaceId: WS,
  title: "Retry loops are out",
  tags: ["agents", "reliability"],
  createdAt: iso(-2),
};

const store: Store = {
  version: 1,
  workspaces: [],
  episodes: [],
  transcriptSegments: [],
  clips: [
    clip("a", 50, "posted"),
    clip("b", 70, "posted"),
    clip("c", 80, "posted"),
    clip("d", 65, "draft"),
    { ...clip("e", 60, "approved"), scheduledAt: iso(2) },
    clip("other", 90, "posted", OTHER_WS),
  ],
  hooks: [],
  predictionLogs: [],
  posts: [post("a", iso(-1)), post("b", iso(-2))],
  snapshots: [
    snapshot("a", 60),
    snapshot("b", 50),
    snapshot("c", 70),
    snapshot("other", 95),
  ],
  audit: [],
  jobs: [],
  scripts: [],
  trends: [
    trend,
    { ...trend, id: "trend-other", workspaceId: OTHER_WS, title: "Other workspace trend" },
  ],
};

describe("buildDigest", () => {
  it("computes window post count, medians, error and queue counts", () => {
    const digest = buildDigest(store, WS, 7);
    expect(digest.stats).toEqual({
      postedInWindow: 2,
      medianActualRetentionPct: 60,
      meanAbsRetentionError: 13.3,
      draftsAwaitingApproval: 1,
      approvedAwaitingPost: 1,
      scheduledNext7d: 1,
      trendsCaptured: 1,
    });
  });

  it("writes honest best/worst deltas and the north star into the body", () => {
    const digest = buildDigest(store, WS, 7);
    expect(digest.body).toContain("Hukora digest");
    expect(digest.body).toContain("Median actual retention (all tracked): 60%");
    expect(digest.body).toContain("Mean absolute prediction error: 13.3 pts");
    expect(digest.body).toContain("Best call: “Clip a” +10 (60% actual)");
    expect(digest.body).toContain("Worst miss: “Clip b” -20 (50% actual)");
    expect(digest.body).toContain("Predictions logged before posting — misses included above on purpose.");
  });

  it("returns null metrics when a workspace has no results yet", () => {
    const empty: Store = {
      ...store,
      clips: [],
      posts: [],
      snapshots: [],
      trends: [],
    };
    const digest = buildDigest(empty, WS, 7);
    expect(digest.stats.medianActualRetentionPct).toBeNull();
    expect(digest.stats.meanAbsRetentionError).toBeNull();
    expect(digest.body).toContain("— no results yet");
  });
});
