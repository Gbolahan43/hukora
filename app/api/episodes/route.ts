import { NextResponse } from "next/server";
import { episodesWithCounts, getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toNum, toStr } from "@/lib/server-http";
import { planCapLabel, planCapSec } from "@/lib/rubric";
import { detectTranscriptKind, parseTranscript } from "@/lib/transcript";
import type { FormatProfile, RightsBasis, RightsInfo, SourceType, SourceVideo } from "@/lib/ledger-types";
import { extractYouTubeId, isoDurationToSec } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const FORMATS: FormatProfile[] = ["talking-head", "two-person", "screen"];
const SOURCE_TYPES: SourceType[] = ["youtube", "vimeo", "upload", "rss"];



/** Best-effort duration probe via YouTube Data API when a key is configured. */
async function probeYouTubeDuration(videoId: string): Promise<number | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${videoId}&key=${key}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: { contentDetails?: { duration?: string } }[];
    };
    const iso = data.items?.[0]?.contentDetails?.duration;
    return iso ? isoDurationToSec(iso) : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const store = getStore();
  const workspaceId = new URL(req.url).searchParams.get("workspaceId") ?? undefined;
  return NextResponse.json({ episodes: episodesWithCounts(store, workspaceId) });
}

/**
 * POST /api/episodes — ingest (F1.1/F1.2/F1.3).
 * Body: { workspaceId, title, sourceUrl?, sourceType?, formatProfile,
 *         durationSec?, language?, transcriptText?, fileName? }
 * Transcript (SRT/VTT/plain) is parsed immediately; without one the episode
 * waits at status "ingested" for the ASR slice.
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const workspaceId = toStr(body.workspaceId);
  const workspace = store.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) return jsonError("Unknown workspaceId.", 400, "unknown_workspace");

  const title = toStr(body.title);
  if (!title) return jsonError("Episode title is required.");

  // Rule 1 — rights first: no basis + attestation, no ingest.
  const rightsBasis = toStr(body.rightsBasis) as RightsBasis | null;
  const attested = body.attested === true || body.attested === "1";
  if (!rightsBasis || (rightsBasis !== "recorded-by-me" && rightsBasis !== "written-permission") || !attested) {
    return NextResponse.json(
      {
        error: "rights_required",
        message:
          "Rights first: choose a rights basis (recorded by me / written permission), note the proof, and attest before ingest. No source, no render.",
      },
      { status: 422 },
    );
  }
  const rights: RightsInfo = {
    basis: rightsBasis,
    proofNote: toStr(body.rightsProofNote) ?? undefined,
    attestedBy: toStr(body.attestedBy) ?? "operator",
    attestedAt: nowIso(),
  };

  const formatRaw = toStr(body.formatProfile) as FormatProfile | null;
  const formatProfile: FormatProfile =
    formatRaw && FORMATS.includes(formatRaw) ? formatRaw : "two-person";

  const sourceUrl = toStr(body.sourceUrl) ?? undefined;
  const sourceTypeRaw = toStr(body.sourceType) as SourceType | null;
  let sourceType: SourceType =
    sourceTypeRaw && SOURCE_TYPES.includes(sourceTypeRaw) ? sourceTypeRaw : "upload";
  if (sourceUrl && extractYouTubeId(sourceUrl)) sourceType = "youtube";
  const youtubeVideoId = sourceUrl ? extractYouTubeId(sourceUrl) ?? undefined : undefined;

  let durationSec = toNum(body.durationSec) ?? undefined;
  if (durationSec === undefined && youtubeVideoId) {
    durationSec = (await probeYouTubeDuration(youtubeVideoId)) ?? undefined;
  }
  if (durationSec !== undefined && durationSec > planCapSec(workspace.plan)) {
    return NextResponse.json(
      {
        error: "over_cap",
        message: `This video is ${Math.round(durationSec / 60)} min — over the ${planCapLabel(workspace.plan)} per-video cap for the ${workspace.plan} plan. Upgrade the plan or split the recording.`,
        capSec: planCapSec(workspace.plan),
        upgradePath: workspace.plan === "free" ? "creator" : workspace.plan === "creator" ? "growth" : "dfy",
      },
      { status: 422 },
    );
  }

  const transcriptText = typeof body.transcriptText === "string" ? body.transcriptText : "";
  const segments = transcriptText.trim() ? parseTranscript(transcriptText) : [];
  const transcriptSource = segments.length ? detectTranscriptKind(transcriptText) : undefined;

  const ep: SourceVideo = {
    id: newId("ep"),
    workspaceId: workspace.id,
    title,
    sourceType,
    sourceUrl,
    youtubeVideoId,
    fileName: toStr(body.fileName) ?? undefined,
    durationSec,
    formatProfile,
    language: toStr(body.language) ?? "en",
    status: segments.length ? "ready" : "ingested",
    transcriptSource,
    rights,
    origin: "ingest",
    createdAt: nowIso(),
  };
  store.episodes.push(ep);

  for (const seg of segments) {
    store.transcriptSegments.push({
      id: newId("seg"),
      videoId: ep.id,
      startSec: seg.startSec,
      endSec: seg.endSec,
      speaker: seg.speaker,
      text: seg.text,
      confidence: seg.confidence,
      createdAt: ep.createdAt,
    });
  }

  logAudit(
    store,
    workspace.id,
    "operator",
    "episode.ingested",
    "episode",
    ep.id,
    `Ingested “${title}” (${formatProfile}${youtubeVideoId ? `, YouTube ${youtubeVideoId}` : ""}) — ${segments.length} transcript segments${segments.length ? ` (${transcriptSource})` : ", awaiting ASR"}.`,
  );
  saveStore();

  const created = episodesWithCounts(store).find((e) => e.id === ep.id);
  return NextResponse.json({ episode: created }, { status: 201 });
}
