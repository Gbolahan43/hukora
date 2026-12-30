/**
 * Clip-ledger data model — PRD §8 entities, typed for the V1 pipeline.
 * Append-only performance history: snapshots are never overwritten, every
 * prediction carries its rubric version, every operator edit is audited.
 */

export type PlanId = "free" | "creator" | "growth" | "dfy";
export type FormatProfile = "talking-head" | "two-person" | "screen";
export type SourceType = "youtube" | "vimeo" | "upload" | "rss" | "drive";
export type EpisodeStatus = "ingested" | "ready" | "failed";
export type ClipStatus = "draft" | "approved" | "posted" | "rejected";
export type PlatformId = "youtube-shorts" | "tiktok" | "instagram-reels";
export type SnapshotSource = "manual" | "youtube-api" | "csv" | "sample";
export type TranscriptSource = "srt" | "vtt" | "txt" | "asr" | "sample";

/** Master-prompt Rule 1 (rights first): every source carries a basis + proof. */
export type RightsBasis = "recorded-by-me" | "written-permission";

export interface RightsInfo {
  basis: RightsBasis;
  /** e.g. "own recording, 2026-12-27" or "email permission from X, 2026-12-20". */
  proofNote?: string;
  attestedBy: string;
  attestedAt: string;
}

export interface WordTiming {
  w: string;
  start: number;
  end: number;
  p?: number; // ASR confidence 0..1
}

/** Caption Studio — per-clip burned-caption look, applied at export. */
export type CaptionFontId = "geist" | "instrument-serif" | "bebas-neue";
export type CaptionAnimation = "word-pop" | "fade" | "none";
export type CaptionPosition = "lower" | "center";

export interface CaptionStyle {
  /** Stable preset id for UI grouping; customised styles keep the base id. */
  preset: string;
  font: CaptionFontId;
  /** ASS font size in 1080×1920 PlayRes coordinates. */
  fontSize: number;
  bold: boolean;
  italic: boolean;
  uppercase: boolean;
  primaryColor: string;
  highlightColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadow: number;
  animation: CaptionAnimation;
  position: CaptionPosition;
}

export type JobType = "transcribe" | "export" | "voiceover" | "video";

export interface ExternalRef {
  provider: "youtube" | "vimeo" | "drive";
  externalId: string;
  webUrl?: string;
  title?: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  durationSec?: number;
  viewCount?: number;
}
export type JobStatus = "queued" | "running" | "done" | "failed";

export interface JobRecord {
  id: string;
  type: JobType;
  episodeId: string;
  clipId?: string;
  workspaceId: string;
  status: JobStatus;
  voiceover?: boolean;
  studioMode?: "draft" | "flux";
  message?: string;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string;
}

export interface Workspace {
  id: string;
  name: string;
  niche: string;
  plan: PlanId;
  platformConnections: {
    youtube?: { channelId?: string; channelTitle?: string; connectedAt: string };
  };
  consentFlags: { trainingOptIn: boolean };
  createdAt: string;
}

export interface SourceVideo {
  id: string;
  workspaceId: string;
  title: string;
  sourceType: SourceType;
  sourceUrl?: string;
  youtubeVideoId?: string;
  fileName?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  formatProfile: FormatProfile;
  language: string;
  status: EpisodeStatus;
  transcriptSource?: TranscriptSource;
  /** Rights on file (required for new ingests; legacy rows backfilled on load). */
  rights?: RightsInfo;
  /** Where this source came from (link import metadata/modules). */
  external?: ExternalRef;
  /** Stored upload file name under data/uploads/<episodeId>/ (upload ingests only). */
  storedFileName?: string;
  /** "sample-seed" for the demo dataset, "ingest" for real operator/client intake. */
  origin: "sample-seed" | "ingest";
  createdAt: string;
}

export interface TranscriptSegment {
  id: string;
  videoId: string;
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  confidence: number | null;
  /** Word-level timings from ASR (click-to-seek + confidence flags in the editor). */
  words?: WordTiming[];
  createdAt: string;
}

export interface ClipRecord {
  id: string;
  videoId: string;
  workspaceId: string;
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  topicTags: string[];
  predictedScore: number; // 0–100, rubric output at log time
  predictedRetentionPct: number; // % predicted average retention
  scoreReasons: string[];
  framingMode: string;
  status: ClipStatus;
  createdBy: "ai" | "operator" | "sample";
  exportStatus?: "none" | "rendering" | "ready" | "failed";
  exportFile?: string;
  srtFile?: string;
  hookVariants?: string[];
  selectedHook?: string;
  originalValueStatus?: "pass" | "warn" | "fail";
  originalValueReasons?: string[];
  similarityWarning?: string | null;
  posterFile?: string;
  packFile?: string;
  scheduledAt?: string | null;
  approvedAt?: string;
  scriptId?: string;
  voiceoverFile?: string;
  studioFile?: string;
  characterPrompt?: string;
  /** Caption Studio style (backfilled to the Hukora Classic default on load). */
  captionStyle?: CaptionStyle;
  createdAt: string;
}

export interface StudioScene {
  index: number;
  kind: "hook" | "point" | "cta";
  line: string;
  visualPrompt: string;
  durationSec: number;
}

export interface ScriptRecord {
  id: string;
  clipId: string;
  workspaceId: string;
  title: string;
  hook: string;
  points: string[];
  cta: string;
  fullText: string;
  status: "draft" | "approved";
  /** Realistic synthetic voice/content must be disclosed when posted. */
  disclosureRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TrendRecord {
  id: string;
  workspaceId: string;
  title: string;
  sourceUrl?: string;
  note?: string;
  tags: string[];
  usedForEpisodeId?: string;
  createdAt: string;
}

export interface HookVariant {
  id: string;
  clipId: string;
  text: string;
  hookType: string;
  predictedScore: number;
  chosen: boolean;
  sourceSegmentRefs: string[];
}

export interface PredictionLog {
  id: string;
  clipId: string;
  rubricVersion: string;
  weights: Record<string, number>;
  loggedAt: string;
}

export interface PlatformPost {
  id: string;
  clipId: string;
  platform: PlatformId;
  externalPostId?: string;
  url?: string;
  publishedAt: string;
  title: string;
  hookVariantId?: string;
}

export interface PerformanceSnapshot {
  id: string;
  postId: string;
  clipId: string;
  workspaceId: string;
  capturedAt: string;
  source: SnapshotSource;
  views: number | null;
  avgViewDurationSec: number | null;
  retentionPct: number | null;
  likes: number | null;
  commentsCount: number | null;
  shares: number | null;
  subsGained: number | null;
  note?: string;
}

export interface AuditEntry {
  id: string;
  workspaceId: string;
  actor: "operator" | "client" | "system";
  action: string;
  entityType: string;
  entityId: string;
  detail: string;
  createdAt: string;
}

/* ---------- Joined read models (ledger UI) ---------- */

export interface LedgerRow {
  clip: ClipRecord;
  episodeTitle: string;
  formatProfile: FormatProfile;
  chosenHook: HookVariant | null;
  prediction: PredictionLog | null;
  post: PlatformPost | null;
  latestSnapshot: PerformanceSnapshot | null;
  snapshotCount: number;
  predictedRank: number;
  /** actual retention − predicted retention (points). Null until results land. */
  retentionDelta: number | null;
}

export interface LedgerStats {
  clipsLogged: number;
  withPrediction: number;
  /** % of clips with an immutable prediction log — V1 exit gate is 100%. */
  predictionCompletenessPct: number;
  withOutcome: number;
  outcomeCompletenessPct: number;
  meanAbsRetentionError: number | null;
  medianActualRetentionPct: number | null;
}

export interface EpisodeWithCounts extends SourceVideo {
  segmentCount: number;
  clipCount: number;
}
