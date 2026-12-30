/**
 * Server-side ledger store (Slice 1) — JSON file persistence, append-only
 * semantics, atomic writes. Seeded once from the sample dataset so the
 * operator console shows a full prediction→outcome history on day one.
 *
 * File location: $HUKORA_DATA_FILE or ./data/hukora-store.json (cwd-relative).
 * Production swap path: same module API over Postgres/SQLite — routes and
 * UI never touch the file directly.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  CLIPS_BY_PROJECT,
  PROJECTS,
  SAMPLE_RESULTS,
  type Clip,
} from "./mock-data";
import { RUBRIC_VERSION, RUBRIC_WEIGHTS } from "./rubric";
import { parseTimeToSec } from "./transcript";
import { defaultCaptionStyle } from "./captions";
import type {
  AuditEntry,
  ClipRecord,
  EpisodeWithCounts,
  HookVariant,
  JobRecord,
  LedgerRow,
  LedgerStats,
  PerformanceSnapshot,
  PlatformPost,
  PredictionLog,
  ScriptRecord,
  SourceVideo,
  TranscriptSegment,
  TrendRecord,
  Workspace,
} from "./ledger-types";

export interface Store {
  version: 1;
  workspaces: Workspace[];
  episodes: SourceVideo[];
  transcriptSegments: TranscriptSegment[];
  clips: ClipRecord[];
  hooks: HookVariant[];
  predictionLogs: PredictionLog[];
  posts: PlatformPost[];
  snapshots: PerformanceSnapshot[];
  audit: AuditEntry[];
  jobs: JobRecord[];
  scripts: ScriptRecord[];
  trends: TrendRecord[];
}

export const SAMPLE_WORKSPACE_ID = "ws-demo-sample";

function dataFile(): string {
  return process.env.HUKORA_DATA_FILE ?? path.join(process.cwd(), "data", "hukora-store.json");
}

const cacheKey = "__hukoraLedgerStoreV1";

function load(): Store {
  const g = globalThis as unknown as Record<string, Store | undefined>;
  if (g[cacheKey]) return g[cacheKey] as Store;
  const file = dataFile();
  let store: Store | null = null;
  try {
    if (fs.existsSync(file)) {
      store = JSON.parse(fs.readFileSync(file, "utf8")) as Store;
    }
  } catch {
    store = null;
  }
  if (!store || store.version !== 1) {
    store = seedStore();
    persist(store);
  }
  // Normalize pre-Slice-2 data files: jobs collection + rights backfill.
  store.jobs ??= [];
  store.scripts ??= [];
  store.trends ??= [];
  for (const ep of store.episodes) {
    ep.rights ??= {
      basis: "recorded-by-me",
      proofNote: "Legacy record — rights attestation predates the rights-first rule.",
      attestedBy: "system",
      attestedAt: ep.createdAt,
    };
  }
  // Caption Studio backfill: every existing clip gets the Hukora Classic look.
  for (const clip of store.clips) {
    clip.captionStyle ??= defaultCaptionStyle();
  }
  g[cacheKey] = store;
  return store;
}

export function getStore(): Store {
  return load();
}

export function saveStore(): void {
  persist(load());
}

function persist(store: Store): void {
  const file = dataFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

export function uploadsRoot(): string {
  return path.join(process.cwd(), "data", "uploads");
}

export function episodeUploadDir(episodeId: string): string {
  const dir = path.join(uploadsRoot(), episodeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function logAudit(
  store: Store,
  workspaceId: string,
  actor: AuditEntry["actor"],
  action: string,
  entityType: string,
  entityId: string,
  detail: string,
): void {
  store.audit.push({
    id: newId("aud"),
    workspaceId,
    actor,
    action,
    entityType,
    entityId,
    detail,
    createdAt: nowIso(),
  });
}

/* ---------------- Seed from the sample dataset ---------------- */

function seedStore(): Store {
  const store: Store = {
    version: 1,
    workspaces: [],
    episodes: [],
    transcriptSegments: [],
    clips: [],
    hooks: [],
    predictionLogs: [],
    posts: [],
    snapshots: [],
    audit: [],
    jobs: [],
    scripts: [],
    trends: [],
  };
  const t = nowIso();
  const ws: Workspace = {
    id: SAMPLE_WORKSPACE_ID,
    name: "Sample workspace — Agents in Production",
    niche: "AI / software podcast",
    plan: "dfy",
    platformConnections: {},
    consentFlags: { trainingOptIn: true },
    createdAt: t,
  };
  store.workspaces.push(ws);

  const actualByClipId = new Map(SAMPLE_RESULTS.map((r) => [r.clipId, r.actualRetention]));
  // Ep.23 (last week's pack, already learning) gets gentle actuals around prediction.
  const ep23Offsets = [2, -1, 3, 0, -2, 1];

  for (const project of PROJECTS) {
    const ep: SourceVideo = {
      id: `ep-${project.id}`,
      workspaceId: ws.id,
      title: project.title,
      sourceType: "upload",
      fileName: `${project.id}.mp4`,
      durationSec: project.durationMin * 60,
      formatProfile: "two-person",
      language: "en",
      status: "ready",
      transcriptSource: "sample",
      rights: {
        basis: "recorded-by-me",
        proofNote: "Sample seed — fictional demo content.",
        attestedBy: "sample-seed",
        attestedAt: t,
      },
      origin: "sample-seed",
      createdAt: t,
    };
    store.episodes.push(ep);

    const clips: Clip[] = CLIPS_BY_PROJECT[project.id] ?? [];
    clips.forEach((clip, i) => {
      const startSec = parseTimeToSec(clip.startTime) ?? i * 300;
      const chosen = clip.hooks.find((h) => h.id === clip.selectedHookId) ?? clip.hooks[0];
      const rec: ClipRecord = {
        id: clip.id,
        videoId: ep.id,
        workspaceId: ws.id,
        title: clip.title,
        startSec,
        endSec: startSec + clip.durationSec,
        durationSec: clip.durationSec,
        topicTags: [clip.topic],
        predictedScore: chosen?.predictedScore ?? 70,
        predictedRetentionPct: clip.expectedRetention,
        scoreReasons: clip.whyThisClip,
        framingMode: "two-person-switch",
        status: project.id.includes("25") ? "approved" : "posted",
        createdBy: "sample",
        captionStyle: defaultCaptionStyle(),
        createdAt: t,
      };
      store.clips.push(rec);

      for (const h of clip.hooks) {
        const hv: HookVariant = {
          id: h.id,
          clipId: clip.id,
          text: h.text,
          hookType: clip.hookType,
          predictedScore: h.predictedScore,
          chosen: h.id === clip.selectedHookId,
          sourceSegmentRefs: [],
        };
        store.hooks.push(hv);
      }
      store.predictionLogs.push({
        id: newId("pred"),
        clipId: clip.id,
        rubricVersion: RUBRIC_VERSION,
        weights: { ...RUBRIC_WEIGHTS },
        loggedAt: t,
      });
      store.transcriptSegments.push({
        id: newId("seg"),
        videoId: ep.id,
        startSec,
        endSec: startSec + clip.durationSec,
        speaker: clip.speakers,
        text: clip.transcriptExcerpt.replace(/[“”]/g, ""),
        confidence: null,
        createdAt: t,
      });

      // Published packs get a post + a first results snapshot.
      const actual =
        project.id.includes("24") || !project.id.includes("23")
          ? actualByClipId.get(clip.id)
          : clip.expectedRetention + (ep23Offsets[i % ep23Offsets.length] ?? 0);
      if (rec.status === "posted" && actual !== undefined) {
        const post: PlatformPost = {
          id: newId("post"),
          clipId: clip.id,
          platform: "youtube-shorts",
          externalPostId: `sample-${clip.id}`,
          publishedAt: t,
          title: clip.title,
          hookVariantId: chosen?.id,
        };
        store.posts.push(post);
        store.snapshots.push({
          id: newId("snap"),
          postId: post.id,
          clipId: clip.id,
          workspaceId: ws.id,
          capturedAt: t,
          source: "sample",
          views: Math.round((actual / 74) * 48200),
          avgViewDurationSec: Math.round(clip.durationSec * (actual / 100)),
          retentionPct: actual,
          likes: Math.round((actual / 74) * 3100),
          commentsCount: Math.round((actual / 74) * 214),
          shares: Math.round((actual / 74) * 97),
          subsGained: Math.max(1, Math.round((actual / 74) * 38)),
          note: "Sample first-week results (seeded).",
        });
      }
    });
  }

  logAudit(store, ws.id, "system", "seed", "workspace", ws.id, "Sample ledger seeded from demo dataset (Ep.23–25).");
  return store;
}

/* ---------------- Read models ---------------- */

export function episodesWithCounts(store: Store, workspaceId?: string): EpisodeWithCounts[] {
  return store.episodes
    .filter((e) => !workspaceId || e.workspaceId === workspaceId)
    .map((e) => ({
      ...e,
      segmentCount: store.transcriptSegments.filter((s) => s.videoId === e.id).length,
      clipCount: store.clips.filter((c) => c.videoId === e.id).length,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildLedger(store: Store, workspaceId?: string): { rows: LedgerRow[]; stats: LedgerStats; audit: AuditEntry[] } {
  const clips = store.clips.filter((c) => !workspaceId || c.workspaceId === workspaceId);

  const rankByClip = new Map<string, number>();
  const byEpisode = new Map<string, ClipRecord[]>();
  for (const c of clips) {
    const list = byEpisode.get(c.videoId) ?? [];
    list.push(c);
    byEpisode.set(c.videoId, list);
  }
  for (const list of byEpisode.values()) {
    [...list]
      .sort((a, b) => b.predictedScore - a.predictedScore || a.createdAt.localeCompare(b.createdAt))
      .forEach((c, i) => rankByClip.set(c.id, i + 1));
  }

  const rows: LedgerRow[] = clips.map((clip) => {
    const ep = store.episodes.find((e) => e.id === clip.videoId);
    const chosenHook = store.hooks.find((h) => h.clipId === clip.id && h.chosen) ?? null;
    const prediction = store.predictionLogs.find((p) => p.clipId === clip.id) ?? null;
    const post =
      store.posts
        .filter((p) => p.clipId === clip.id)
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0] ?? null;
    const snaps = store.snapshots
      .filter((s) => s.clipId === clip.id)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
    const latestSnapshot = snaps[0] ?? null;
    const retentionDelta =
      latestSnapshot?.retentionPct != null
        ? Math.round((latestSnapshot.retentionPct - clip.predictedRetentionPct) * 10) / 10
        : null;
    return {
      clip,
      episodeTitle: ep?.title ?? "(missing episode)",
      formatProfile: ep?.formatProfile ?? "talking-head",
      chosenHook,
      prediction,
      post,
      latestSnapshot,
      snapshotCount: snaps.length,
      predictedRank: rankByClip.get(clip.id) ?? 0,
      retentionDelta,
    };
  });
  rows.sort((a, b) => b.clip.createdAt.localeCompare(a.clip.createdAt));

  const withPrediction = rows.filter((r) => r.prediction).length;
  const withOutcome = rows.filter((r) => r.latestSnapshot).length;
  const errors = rows
    .map((r) => (r.retentionDelta === null ? null : Math.abs(r.retentionDelta)))
    .filter((v): v is number => v !== null);
  const actuals = rows
    .map((r) => r.latestSnapshot?.retentionPct)
    .filter((v): v is number => v != null)
    .sort((a, b) => a - b);

  return {
    rows,
    stats: {
      clipsLogged: rows.length,
      withPrediction,
      predictionCompletenessPct: rows.length ? Math.round((withPrediction / rows.length) * 100) : 100,
      withOutcome,
      outcomeCompletenessPct: rows.length ? Math.round((withOutcome / rows.length) * 100) : 0,
      meanAbsRetentionError: errors.length
        ? Math.round((errors.reduce((s, v) => s + v, 0) / errors.length) * 10) / 10
        : null,
      medianActualRetentionPct: actuals.length
        ? actuals[Math.floor(actuals.length / 2)]
        : null,
    },
    audit: store.audit
      .filter((a) => !workspaceId || a.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12),
  };
}
