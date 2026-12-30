import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toNum, toStr } from "@/lib/server-http";
import { RUBRIC_VERSION, RUBRIC_WEIGHTS } from "@/lib/rubric";
import { defaultCaptionStyle } from "@/lib/captions";
import type { ClipRecord, HookVariant, PredictionLog } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const FRAMING_BY_FORMAT: Record<string, string> = {
  "talking-head": "face-track-crop",
  "two-person": "two-person-switch",
  screen: "blur-fill",
};

/**
 * POST /api/clips — log a clip into the ledger (F7.1).
 * Writes the clip, its chosen hook, and an IMMUTABLE prediction log stamped
 * with the rubric version. Body: { episodeId, title, startSec, endSec,
 * topicTags?, predictedScore?, predictedRetentionPct?, scoreReasons?,
 * hookText?, hookType?, framingMode?, createdBy? }
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const episodeId = toStr(body.episodeId);
  const episode = store.episodes.find((e) => e.id === episodeId);
  if (!episode) return jsonError("Unknown episodeId.", 400, "unknown_episode");

  const title = toStr(body.title);
  if (!title) return jsonError("Clip title is required.");

  const startSec = toNum(body.startSec);
  const endSec = toNum(body.endSec);
  if (startSec === null || endSec === null || endSec <= startSec) {
    return jsonError("Valid startSec/endSec (end > start) required.");
  }

  const topicTags = Array.isArray(body.topicTags)
    ? body.topicTags.filter((t): t is string => typeof t === "string" && t.trim() !== "")
    : typeof body.topicTags === "string"
      ? body.topicTags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

  const clip: ClipRecord = {
    id: newId("clip"),
    videoId: episode.id,
    workspaceId: episode.workspaceId,
    title,
    startSec,
    endSec,
    durationSec: Math.round(endSec - startSec),
    topicTags,
    predictedScore: Math.min(100, Math.max(0, toNum(body.predictedScore) ?? 60)),
    predictedRetentionPct: Math.min(100, Math.max(0, toNum(body.predictedRetentionPct) ?? 55)),
    scoreReasons: Array.isArray(body.scoreReasons)
      ? body.scoreReasons.filter((r): r is string => typeof r === "string")
      : [],
    framingMode: toStr(body.framingMode) ?? FRAMING_BY_FORMAT[episode.formatProfile] ?? "face-track-crop",
    status: "draft",
    createdBy: body.createdBy === "ai" ? "ai" : "operator",
    captionStyle: defaultCaptionStyle(),
    createdAt: nowIso(),
  };
  store.clips.push(clip);

  let hook: HookVariant | null = null;
  const hookText = toStr(body.hookText);
  if (hookText) {
    hook = {
      id: newId("hook"),
      clipId: clip.id,
      text: hookText,
      hookType: toStr(body.hookType) ?? "bold claim",
      predictedScore: clip.predictedScore,
      chosen: true,
      sourceSegmentRefs: [],
    };
    store.hooks.push(hook);
  }

  const prediction: PredictionLog = {
    id: newId("pred"),
    clipId: clip.id,
    rubricVersion: RUBRIC_VERSION,
    weights: { ...RUBRIC_WEIGHTS },
    loggedAt: clip.createdAt,
  };
  store.predictionLogs.push(prediction);

  logAudit(
    store,
    episode.workspaceId,
    "operator",
    "clip.logged",
    "clip",
    clip.id,
    `Clip “${title}” logged (${clip.durationSec}s) — predicted retention ${clip.predictedRetentionPct}%, score ${clip.predictedScore} (${RUBRIC_VERSION}).`,
  );
  saveStore();

  return NextResponse.json({ clip, hook, prediction }, { status: 201 });
}
