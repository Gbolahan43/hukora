/**
 * Typed API stubs — Phase 2 (app shell).
 * Bodies resolve sample data after a short delay; signatures match the
 * intended REST endpoints (noted per function). Swap bodies for `fetch()`
 * when the backend lands — call sites stay unchanged.
 */
import {
  CLIPS_BY_PROJECT,
  LEARN_INSIGHTS,
  PROJECTS,
  SAMPLE_DFY_CLIENTS,
  SAMPLE_PROJECT,
  SAMPLE_PROJECT_SUMMARIES,
  SAMPLE_RESULTS,
  SAMPLE_SETTINGS,
  WEEKLY_ERROR_TREND,
  checksForClip,
  type Clip,
  type ClipStatus,
  type DfyClient,
  type DfyClipItem,
  type DfyItemStatus,
  type Project,
  type ProjectSummary,
  type SafetyCheck,
  type WeekResult,
  type WorkspaceSettings,
} from "./mock-data";
import type {
  AuditEntry,
  CaptionStyle,
  ClipRecord,
  EpisodeWithCounts,
  JobRecord,
  LedgerRow,
  LedgerStats,
  PlanId,
  PlatformId,
  ScriptRecord,
  SourceVideo,
  StudioScene,
  TrendRecord,
  TranscriptSegment,
  Workspace,
} from "./ledger-types";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function cloneClips(clips: Clip[]): Clip[] {
  return clips.map((c) => ({ ...c, hooks: [...c.hooks], whyThisClip: [...c.whyThisClip] }));
}

function allClips(): Clip[] {
  return Object.values(CLIPS_BY_PROJECT).flat();
}

function findClip(clipId: string): Clip | undefined {
  return allClips().find((c) => c.id === clipId);
}

/** GET /api/projects — project summaries for the grid. */
export async function getProjects(): Promise<ProjectSummary[]> {
  await delay(320);
  return SAMPLE_PROJECT_SUMMARIES.map((s) => ({ ...s, project: { ...s.project } }));
}

/** GET /api/projects/:id — project metadata + format profile. */
export async function getProject(id = SAMPLE_PROJECT.id): Promise<Project> {
  await delay(60);
  const found = PROJECTS.find((p) => p.id === id) ?? SAMPLE_PROJECT;
  return { ...found, id: found.id };
}

/** GET /api/projects/:id/clips — ranked clips with hooks & status. */
export async function getClips(projectId = SAMPLE_PROJECT.id): Promise<Clip[]> {
  await delay(140);
  return cloneClips(CLIPS_BY_PROJECT[projectId] ?? CLIPS_BY_PROJECT[SAMPLE_PROJECT.id]);
}

/** POST /api/clips/:id/hook { hookId } → updated clip. */
export async function selectHook(
  clipId: string,
  hookId: string,
): Promise<Clip & { selectedHookId: string }> {
  await delay(120);
  const clip = findClip(clipId);
  if (!clip) throw new Error(`Unknown clip ${clipId}`);
  return { ...clip, selectedHookId: hookId };
}

/** PATCH /api/clips/:id/status { status } → updated clip. */
export async function updateClipStatus(
  clipId: string,
  status: ClipStatus,
): Promise<Clip & { status: ClipStatus }> {
  await delay(120);
  const clip = findClip(clipId);
  if (!clip) throw new Error(`Unknown clip ${clipId}`);
  return { ...clip, status };
}

/** GET /api/clips/:id/checks — Safety Check report (early warning only). */
export async function getChecks(clipId: string): Promise<SafetyCheck[]> {
  await delay(60);
  const clip = findClip(clipId);
  if (!clip) throw new Error(`Unknown clip ${clipId}`);
  return checksForClip(clip);
}

/**
 * GET /api/clips/:id/results — actual first-week retention vs prediction.
 * Ep. 24 uses the authored sample results; other projects get a
 * deterministic stand-in delta (replaced by real snapshots in production).
 */
export async function getResults(clipId: string): Promise<WeekResult | null> {
  await delay(80);
  const authored = SAMPLE_RESULTS.find((r) => r.clipId === clipId);
  if (authored) return { ...authored };
  const clip = findClip(clipId);
  if (!clip) return null;
  const deltas = [2, 3, -4, 2, -2, 3];
  const actual = Math.max(5, Math.min(95, clip.expectedRetention + deltas[(clip.rank - 1) % deltas.length]));
  return { clipId, actualRetention: actual };
}

/* ---------------- Learn ---------------- */

export interface HookTypeStat {
  hookType: string;
  clips: number;
  avgAbsError: number;
  avgDiff: number; // signed: actual − predicted
}

export interface LearnData {
  rows: (Clip & { actualRetention: number; diff: number })[];
  meanAbsError: number;
  meanBias: number;
  biggestMissTitle: string;
  biggestMissDiff: number;
  topPredictedTitle: string;
  topIsCorrect: boolean;
  hookTypeStats: HookTypeStat[];
  trend: { episode: string; avgError: number }[];
  insights: string[];
}

/** GET /api/projects/:id/learn — predicted-vs-actual aggregation for the latest posted week. */
export async function getLearnData(projectId = SAMPLE_PROJECT.id): Promise<LearnData> {
  await delay(360);
  const clips = CLIPS_BY_PROJECT[projectId] ?? CLIPS_BY_PROJECT[SAMPLE_PROJECT.id];
  const rows = (
    await Promise.all(
      clips.map(async (c) => {
        const res = await getResults(c.id);
        const actualRetention = res?.actualRetention ?? c.expectedRetention;
        return { ...c, actualRetention, diff: actualRetention - c.expectedRetention };
      }),
    )
  ).sort((a, b) => a.rank - b.rank);

  const meanAbsError = rows.reduce((s, r) => s + Math.abs(r.diff), 0) / rows.length;
  const meanBias = rows.reduce((s, r) => s + r.diff, 0) / rows.length;
  const miss = rows.reduce((worst, r) => (Math.abs(r.diff) > Math.abs(worst.diff) ? r : worst), rows[0]);
  const topPredicted = rows.reduce((best, r) => (r.expectedRetention > best.expectedRetention ? r : best), rows[0]);
  const topActual = rows.reduce((best, r) => (r.actualRetention > best.actualRetention ? r : best), rows[0]);

  const byType = new Map<string, { n: number; abs: number; signed: number }>();
  for (const r of rows) {
    const e = byType.get(r.hookType) ?? { n: 0, abs: 0, signed: 0 };
    e.n += 1;
    e.abs += Math.abs(r.diff);
    e.signed += r.diff;
    byType.set(r.hookType, e);
  }
  const hookTypeStats: HookTypeStat[] = [...byType.entries()]
    .map(([hookType, e]) => ({
      hookType,
      clips: e.n,
      avgAbsError: Math.round((e.abs / e.n) * 10) / 10,
      avgDiff: Math.round((e.signed / e.n) * 10) / 10,
    }))
    .sort((a, b) => b.avgAbsError - a.avgAbsError);

  return {
    rows,
    meanAbsError: Math.round(meanAbsError * 10) / 10,
    meanBias: Math.round(meanBias * 10) / 10,
    biggestMissTitle: miss.title,
    biggestMissDiff: miss.diff,
    topPredictedTitle: topPredicted.title,
    topIsCorrect: topPredicted.id === topActual.id,
    hookTypeStats,
    trend: WEEKLY_ERROR_TREND.map((t) => ({ ...t })),
    insights: [...LEARN_INSIGHTS],
  };
}

/* ---------------- Done-For-You queue ---------------- */

/** GET /api/dfy/queue — client episodes with clips awaiting approval. */
export async function getDfyQueue(): Promise<DfyClient[]> {
  await delay(340);
  return SAMPLE_DFY_CLIENTS.map((c) => ({ ...c, items: c.items.map((i) => ({ ...i })) }));
}

/** PATCH /api/dfy/items/:id { status } — record approval / change request. */
export async function updateDfyClipStatus(
  itemId: string,
  status: DfyItemStatus,
): Promise<DfyClipItem> {
  await delay(180);
  for (const client of SAMPLE_DFY_CLIENTS) {
    const item = client.items.find((i) => i.id === itemId);
    if (item) return { ...item, status };
  }
  throw new Error(`Unknown DFY item ${itemId}`);
}

/* ---------------- Settings / quota ---------------- */

/** GET /api/workspace/settings — plan, quota usage, preferences. */
export async function getSettings(): Promise<WorkspaceSettings> {
  await delay(300);
  return { ...SAMPLE_SETTINGS };
}

/** PATCH /api/workspace/settings { ...patch } → saved settings. */
export async function updateSettings(
  patch: Partial<WorkspaceSettings>,
): Promise<WorkspaceSettings> {
  await delay(200);
  return { ...SAMPLE_SETTINGS, ...patch };
}

/** POST /api/dfy/apply — DFY application (landing form). */
export async function requestDFY(payload: {
  name: string;
  email: string;
  showUrl: string;
  cadence: string;
}): Promise<{ ok: true; reference: string }> {
  await delay(200);
  void payload;
  return { ok: true, reference: "DFY-STUB-001" };
}

/* ---------- V1 Slice 1: live ledger API (real fetch) ---------- */

async function liveFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(data?.message ?? `Request failed (${res.status})`);
  return data as T;
}

export async function getLiveWorkspaces(): Promise<Workspace[]> {
  return (await liveFetch<{ workspaces: Workspace[] }>("/api/workspaces")).workspaces;
}

export async function createWorkspace(input: {
  name: string;
  niche?: string;
  plan?: PlanId;
}): Promise<Workspace> {
  const data = await liveFetch<{ workspace: Workspace }>("/api/workspaces", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.workspace;
}

export async function getLiveEpisodes(workspaceId?: string): Promise<EpisodeWithCounts[]> {
  const q = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
  return (await liveFetch<{ episodes: EpisodeWithCounts[] }>(`/api/episodes${q}`)).episodes;
}

export async function ingestEpisode(input: {
  workspaceId: string;
  title: string;
  sourceUrl?: string;
  formatProfile: "talking-head" | "two-person" | "screen";
  durationSec?: number;
  transcriptText?: string;
  fileName?: string;
  rightsBasis?: string;
  rightsProofNote?: string;
  attestedBy?: string;
  attested?: boolean;
}): Promise<EpisodeWithCounts> {
  const data = await liveFetch<{ episode: EpisodeWithCounts }>("/api/episodes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.episode;
}

export async function createLedgerClip(input: {
  episodeId: string;
  title: string;
  startSec: number;
  endSec: number;
  topicTags?: string[];
  predictedScore?: number;
  predictedRetentionPct?: number;
  scoreReasons?: string[];
  hookText?: string;
  hookType?: string;
}): Promise<{ clipId: string }> {
  const data = await liveFetch<{ clip: { id: string } }>("/api/clips", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return { clipId: data.clip.id };
}

export async function getLedger(workspaceId?: string): Promise<{
  rows: LedgerRow[];
  stats: LedgerStats;
  audit: AuditEntry[];
}> {
  const q = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
  return liveFetch(`/api/ledger${q}`);
}

export async function markClipPosted(
  clipId: string,
  input: { platform: PlatformId; url?: string },
): Promise<void> {
  await liveFetch(`/api/clips/${clipId}/post`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function addClipResults(
  clipId: string,
  input: {
    views?: number;
    retentionPct?: number;
    avgViewDurationSec?: number;
    likes?: number;
    commentsCount?: number;
    shares?: number;
    subsGained?: number;
    note?: string;
  },
): Promise<void> {
  await liveFetch(`/api/clips/${clipId}/results`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function pullYouTubeResults(clipId: string): Promise<void> {
  await liveFetch(`/api/clips/${clipId}/results/youtube`, { method: "POST" });
}

export async function getOpsStatus(): Promise<{ authRequired: boolean; authed: boolean }> {
  return liveFetch("/api/ops/status");
}

export async function unlockOps(pin: string): Promise<void> {
  await liveFetch("/api/ops/unlock", {
    method: "POST",
    body: JSON.stringify({ pin }),
  });
}

export async function getEpisodeDetail(episodeId: string): Promise<{
  episode: SourceVideo;
  transcriptSegments: TranscriptSegment[];
  clips: ClipRecord[];
  scripts: ScriptRecord[];
}> {
  return liveFetch(`/api/episodes/${episodeId}`);
}

/** Multipart upload (browser sets the boundary — no JSON content-type). */
export async function uploadEpisodeFile(input: {
  file: File;
  workspaceId: string;
  title: string;
  formatProfile: "talking-head" | "two-person" | "screen";
  rightsBasis: string;
  rightsProofNote?: string;
  attestedBy?: string;
}): Promise<SourceVideo> {
  const form = new FormData();
  form.append("file", input.file);
  form.append("workspaceId", input.workspaceId);
  form.append("title", input.title);
  form.append("formatProfile", input.formatProfile);
  form.append("rightsBasis", input.rightsBasis);
  if (input.rightsProofNote) form.append("rightsProofNote", input.rightsProofNote);
  if (input.attestedBy) form.append("attestedBy", input.attestedBy);
  form.append("attested", "1");
  const res = await fetch("/api/episodes/upload", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { message?: string; episode?: SourceVideo };
  if (!res.ok) throw new Error(data?.message ?? `Upload failed (${res.status})`);
  if (!data.episode) throw new Error("Upload failed — no episode returned.");
  return data.episode;
}

export async function startTranscription(episodeId: string): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/episodes/${episodeId}/transcribe`, {
    method: "POST",
  });
  return data.job;
}

export async function getJob(jobId: string): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/jobs/${jobId}`);
  return data.job;
}

export async function saveTranscript(
  episodeId: string,
  segments: Array<{ id: string; speaker: string; text: string }>,
): Promise<void> {
  await liveFetch(`/api/episodes/${episodeId}/transcript`, {
    method: "PATCH",
    body: JSON.stringify({ segments }),
  });
}

type ImportInput = {
  url: string;
  workspaceId: string;
  title?: string;
  formatProfile?: "talking-head" | "two-person" | "screen";
  rightsBasis: string;
  rightsProofNote?: string;
  attestedBy?: string;
  attested: boolean;
};

async function importEpisode(source: "drive" | "vimeo" | "youtube", input: ImportInput): Promise<SourceVideo> {
  const data = await liveFetch<{ episode: SourceVideo }>(`/api/episodes/import/${source}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.episode;
}

export function importDriveEpisode(input: ImportInput): Promise<SourceVideo> {
  return importEpisode("drive", input);
}
export function importVimeoEpisode(input: ImportInput): Promise<SourceVideo> {
  return importEpisode("vimeo", input);
}
export function importYoutubeEpisode(input: ImportInput): Promise<SourceVideo> {
  return importEpisode("youtube", input);
}

export async function attachEpisodeFile(episodeId: string, file: File): Promise<SourceVideo> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`/api/episodes/${episodeId}/attach`, { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { message?: string; episode?: SourceVideo };
  if (!res.ok) throw new Error(data?.message ?? `Attach failed (${res.status})`);
  if (!data.episode) throw new Error("Attach failed — no episode returned.");
  return data.episode;
}

export async function suggestClips(episodeId: string, count = 5): Promise<ClipRecord[]> {
  const data = await liveFetch<{ clips: ClipRecord[] }>(`/api/episodes/${episodeId}/suggest-clips`, {
    method: "POST",
    body: JSON.stringify({ count }),
  });
  return data.clips;
}

export async function updateClipTiming(
  clipId: string,
  patch: { title?: string; startSec?: number; endSec?: number },
): Promise<void> {
  await liveFetch(`/api/clips/${clipId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function exportClip(clipId: string, force = false, voiceover = false): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/clips/${clipId}/export`, {
    method: "POST",
    body: JSON.stringify({ force, voiceover }),
  });
  return data.job;
}

export async function draftClipScript(clipId: string, regenerate = false): Promise<ScriptRecord> {
  const data = await liveFetch<{ script: ScriptRecord }>(`/api/clips/${clipId}/script`, {
    method: "POST",
    body: JSON.stringify({ regenerate }),
  });
  return data.script;
}

export async function patchClipScript(
  clipId: string,
  patch: { fullText?: string; hook?: string; points?: string[]; cta?: string; status?: "draft" | "approved"; disclosureRequired?: boolean },
): Promise<ScriptRecord> {
  const data = await liveFetch<{ script: ScriptRecord }>(`/api/clips/${clipId}/script`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return data.script;
}

export async function synthesizeClipVoiceover(clipId: string): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/clips/${clipId}/script/voiceover`, { method: "POST" });
  return data.job;
}

export async function patchClipFields(
  clipId: string,
  patch: { characterPrompt?: string; scheduledAt?: string | null; approve?: boolean },
): Promise<void> {
  await liveFetch(`/api/clips/${clipId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function updateClipCaptionStyle(clipId: string, captionStyle: CaptionStyle): Promise<void> {
  await liveFetch(`/api/clips/${clipId}`, { method: "PATCH", body: JSON.stringify({ captionStyle }) });
}

export async function planStudioScenes(clipId: string): Promise<StudioScene[]> {
  const data = await liveFetch<{ scenes: StudioScene[] }>(`/api/clips/${clipId}/studio`, {
    method: "POST",
    body: JSON.stringify({ action: "scenes" }),
  });
  return data.scenes;
}

export async function renderStudioDraft(clipId: string): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/clips/${clipId}/studio`, {
    method: "POST",
    body: JSON.stringify({ action: "render-draft" }),
  });
  return data.job;
}

export async function generateStudio(clipId: string): Promise<JobRecord> {
  const data = await liveFetch<{ job: JobRecord }>(`/api/clips/${clipId}/studio`, {
    method: "POST",
    body: JSON.stringify({ action: "generate" }),
  });
  return data.job;
}

export interface CalendarItem {
  clipId: string;
  title: string;
  status: string;
  scheduledAt: string;
  episodeId: string;
  predictedScore: number;
  predictedRetentionPct: number;
  posterFile: string | null;
}

export async function getCalendar(workspaceId: string, days = 30): Promise<{ scheduled: CalendarItem[]; overdue: CalendarItem[] }> {
  return liveFetch(`/api/calendar?workspaceId=${encodeURIComponent(workspaceId)}&days=${days}`);
}

export interface ScorecardRow {
  clipId: string;
  title: string;
  status: string;
  episodeTitle: string;
  predictedRank: number;
  predictedScore: number;
  predictedRetentionPct: number;
  actualRetentionPct: number | null;
  retentionDelta: number | null;
  snapshotCount: number;
  postedAt: string | null;
}

export async function getScorecard(workspaceId: string): Promise<{ stats: LedgerStats; rows: ScorecardRow[] }> {
  return liveFetch(`/api/scorecard?workspaceId=${encodeURIComponent(workspaceId)}`);
}

export async function listTrends(workspaceId: string): Promise<TrendRecord[]> {
  const data = await liveFetch<{ trends: TrendRecord[] }>(`/api/trends?workspaceId=${encodeURIComponent(workspaceId)}`);
  return data.trends;
}

export async function createTrend(input: {
  workspaceId: string;
  title: string;
  sourceUrl?: string;
  note?: string;
  tags?: string[];
}): Promise<TrendRecord> {
  const data = await liveFetch<{ trend: TrendRecord }>("/api/trends", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.trend;
}

export async function linkTrend(trendId: string, episodeId: string): Promise<void> {
  await liveFetch(`/api/trends/${trendId}`, { method: "PATCH", body: JSON.stringify({ episodeId }) });
}

export interface DigestData {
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

export async function getDigest(workspaceId: string, days = 7): Promise<DigestData> {
  const data = await liveFetch<{ digest: DigestData }>(`/api/digest?workspaceId=${encodeURIComponent(workspaceId)}&days=${days}`);
  return data.digest;
}

export async function selectClipHook(clipId: string, hook: string): Promise<void> {
  await liveFetch(`/api/clips/${clipId}`, { method: "PATCH", body: JSON.stringify({ selectedHook: hook }) });
}
