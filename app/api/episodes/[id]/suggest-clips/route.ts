import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toNum } from "@/lib/server-http";
import { suggestMoments } from "@/lib/clips-suggest";
import { assessOriginalValue, findMostSimilar } from "@/lib/similarity";
import { generateSourcePoster } from "@/lib/render";
import { RUBRIC_VERSION, RUBRIC_WEIGHTS } from "@/lib/rubric";
import { defaultCaptionStyle } from "@/lib/captions";
import type { ClipRecord, HookVariant, PredictionLog } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const FRAMING_BY_FORMAT: Record<string, string> = {
  "talking-head": "face-track-crop",
  "two-person": "two-person-crop",
  screen: "blur-fill",
};

/**
 * POST /api/episodes/:id/suggest-clips { count? } — basic Slice 3 moment
 * finding over the transcript. Suggestions are persisted as draft clips
 * WITH immutable predictions (logged before posting, per the loop) and
 * a chosen hook from the speaker's own words. Windows already logged
 * (±2 s) are skipped, so re-running never duplicates the pack.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = (await readJsonBody(req)) ?? {};
  const store = getStore();

  const episode = store.episodes.find((e) => e.id === id);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");

  const segments = store.transcriptSegments
    .filter((s) => s.videoId === episode.id)
    .sort((a, b) => a.startSec - b.startSec);
  if (!segments.length) {
    return jsonError(
      "No transcript for this episode yet — transcribe it (or paste one at ingest) before suggesting clips.",
      422,
      "transcript_required",
    );
  }

  const countRaw = toNum(body.count) ?? 5;
  const count = Math.min(12, Math.max(1, Math.round(countRaw)));
  const suggestions = suggestMoments(segments, count);
  const existing = store.clips.filter((c) => c.videoId === episode.id);
  const overlapsExisting = (start: number, end: number) =>
    existing.some((c) => Math.abs(c.startSec - start) <= 2 && Math.abs(c.endSec - end) <= 2);

  // Rule 4 refs: already-posted Shorts in this workspace (title + spoken words).
  const postedRefs = store.clips
    .filter((c) => c.workspaceId === episode.workspaceId && c.status === "posted")
    .map((c) => ({
      title: c.title,
      text: `${c.title} ${store.transcriptSegments
        .filter((sg) => sg.videoId === c.videoId && sg.endSec > c.startSec && sg.startSec < c.endSec)
        .map((sg) => sg.text)
        .join(" ")}`,
    }));

  const at = nowIso();
  const created: ClipRecord[] = [];
  for (const s of suggestions) {
    if (overlapsExisting(s.startSec, s.endSec)) continue;
    const windowText = segments
      .filter((sg) => sg.endSec > s.startSec && sg.startSec < s.endSec)
      .map((sg) => sg.text)
      .join(" ");
    const ov = assessOriginalValue(windowText);
    const sim = findMostSimilar(`${s.title} ${windowText}`, postedRefs);
    const similarityWarning =
      sim && sim.score >= 0.5
        ? `Very similar to posted Short “${sim.title}” (${Math.round(sim.score * 100)}% wording overlap) — Rule 4: vary the hook or structure before posting.`
        : null;
    const clip: ClipRecord = {
      id: newId("clip"),
      videoId: episode.id,
      workspaceId: episode.workspaceId,
      title: s.title,
      startSec: s.startSec,
      endSec: s.endSec,
      durationSec: s.durationSec,
      topicTags: [],
      predictedScore: s.score,
      predictedRetentionPct: s.predictedRetentionPct,
      scoreReasons: s.scoreReasons,
      framingMode: FRAMING_BY_FORMAT[episode.formatProfile] ?? "face-track-crop",
      status: "draft",
      createdBy: "ai",
      exportStatus: "none",
      hookVariants: s.hookVariants,
      selectedHook: s.hookVariants[0] ?? s.hookText,
      originalValueStatus: ov.status,
      originalValueReasons: ov.reasons,
      similarityWarning,
      captionStyle: defaultCaptionStyle(),
      createdAt: at,
    };
    store.clips.push(clip);
    created.push(clip);

    for (const [vi, vtext] of s.hookVariants.entries()) {
      const hook: HookVariant = {
        id: newId("hook"),
        clipId: clip.id,
        text: vtext,
        hookType: s.hookType,
        predictedScore: s.score,
        chosen: vi === 0,
        sourceSegmentRefs: [],
      };
      store.hooks.push(hook);
    }

    const prediction: PredictionLog = {
      id: newId("pred"),
      clipId: clip.id,
      rubricVersion: RUBRIC_VERSION,
      weights: { ...RUBRIC_WEIGHTS },
      loggedAt: at,
    };
    store.predictionLogs.push(prediction);
  }

  logAudit(
    store,
    episode.workspaceId,
    "operator",
    "clips.suggested",
    "episode",
    episode.id,
    `Clip Studio suggested ${created.length} clip(s) for “${episode.title}” (rubric ${RUBRIC_VERSION}, predictions logged).`,
  );
  saveStore();

  // Thumbnails in the background (best-effort): one poster frame per clip.
  for (const c of created) {
    void generateSourcePoster(episode, c)
      .then((ok) => {
        if (!ok) return;
        const fresh = getStore();
        const target = fresh.clips.find((x) => x.id === c.id);
        if (target && !target.posterFile) {
          target.posterFile = "poster.jpg";
          saveStore();
        }
      })
      .catch(() => {});
  }

  return NextResponse.json({ clips: created, skipped: suggestions.length - created.length }, { status: 201 });
}
