/**
 * Weekly digest builder (Slice 7) — deterministic plain-text summary
 * from the ledger: what posted, how predictions did, what's queued,
 * what trends were captured. Email delivery (SES) is gated separately;
 * the digest text itself is always generated so it can be previewed,
 * copied, or sent by hand.
 */
import type { Store } from "./store";

export interface Digest {
  subject: string;
  body: string;
  period: { from: string; to: string; days: number };
  stats: {
    postedInWindow: number;
    medianActualRetentionPct: number | null;
    meanAbsRetentionError: number | null;
    draftsAwaitingApproval: number;
    approvedAwaitingPost: number;
    scheduledNext7d: number;
    trendsCaptured: number;
  };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

export function buildDigest(store: Store, workspaceId: string, days = 7): Digest {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  const inWindow = (iso?: string | null) => {
    if (!iso) return false;
    const t = Date.parse(iso);
    return !Number.isNaN(t) && t >= from.getTime() && t <= to.getTime();
  };

  const clips = store.clips.filter((c) => c.workspaceId === workspaceId);
  const postsInWindow = store.posts.filter((p) => {
    const clip = clips.find((c) => c.id === p.clipId);
    return !!clip && inWindow(p.publishedAt);
  });

  const actuals: number[] = [];
  const errors: number[] = [];
  const performers: { title: string; delta: number; actual: number }[] = [];
  for (const clip of clips) {
    const snaps = store.snapshots
      .filter((s) => s.clipId === clip.id)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
    const latest = snaps[0];
    if (latest?.retentionPct != null) {
      actuals.push(latest.retentionPct);
      const delta = Math.round((latest.retentionPct - clip.predictedRetentionPct) * 10) / 10;
      errors.push(Math.abs(delta));
      performers.push({ title: clip.title, delta, actual: latest.retentionPct });
    }
  }
  performers.sort((a, b) => b.delta - a.delta);

  const drafts = clips.filter((c) => c.status === "draft").length;
  const approvedWaiting = clips.filter((c) => c.status === "approved").length;
  const next7 = new Date(to.getTime() + 7 * 24 * 60 * 60 * 1000);
  const scheduledNext7d = clips.filter((c) => {
    if (!c.scheduledAt || c.status === "posted") return false;
    const t = Date.parse(c.scheduledAt);
    return !Number.isNaN(t) && t >= from.getTime() && t <= next7.getTime();
  }).length;
  const trendsInWindow = store.trends.filter((t) => t.workspaceId === workspaceId && inWindow(t.createdAt));

  const medianActual = median(actuals);
  const meanAbsErr = errors.length ? Math.round((errors.reduce((a, b) => a + b, 0) / errors.length) * 10) / 10 : null;

  const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
  const lines: string[] = [
    `Hukora digest — ${fmtDate(from)} → ${fmtDate(to)} (${days}d)`,
    "",
    `Posted in window: ${postsInWindow.length}`,
    ...postsInWindow.slice(0, 10).map((p) => {
      const clip = clips.find((c) => c.id === p.clipId);
      return `  • ${clip?.title ?? p.clipId} (${p.platform}, ${p.publishedAt.slice(0, 10)})`;
    }),
    "",
    `Median actual retention (all tracked): ${medianActual != null ? `${medianActual}%` : "— no results yet"}`,
    `Mean absolute prediction error: ${meanAbsErr != null ? `${meanAbsErr} pts` : "—"}`,
  ];
  if (performers.length) {
    const best = performers[0];
    const worst = performers[performers.length - 1];
    lines.push(`  Best call: “${best.title}” ${best.delta >= 0 ? "+" : ""}${best.delta} (${best.actual}% actual)`);
    if (worst.title !== best.title) {
      lines.push(`  Worst miss: “${worst.title}” ${worst.delta >= 0 ? "+" : ""}${worst.delta} (${worst.actual}% actual)`);
    }
  }
  lines.push(
    "",
    `Queue: ${drafts} draft(s) awaiting approval · ${approvedWaiting} approved awaiting post · ${scheduledNext7d} scheduled in the next 7 days`,
    "",
    `Trends captured: ${trendsInWindow.length}`,
    ...trendsInWindow.slice(0, 8).map((t) => `  • ${t.title}${t.tags.length ? ` [${t.tags.join(", ")}]` : ""}`),
    "",
    "North star: median actual retention trending up. Predictions logged before posting — misses included above on purpose.",
  );

  return {
    subject: `Hukora digest — week of ${fmtDate(from)}`,
    body: lines.join("\n"),
    period: { from: from.toISOString(), to: to.toISOString(), days },
    stats: {
      postedInWindow: postsInWindow.length,
      medianActualRetentionPct: medianActual,
      meanAbsRetentionError: meanAbsErr,
      draftsAwaitingApproval: drafts,
      approvedAwaitingPost: approvedWaiting,
      scheduledNext7d,
      trendsCaptured: trendsInWindow.length,
    },
  };
}
