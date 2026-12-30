import { NextResponse } from "next/server";
import { getStore, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";
import { runTranscriptionJob } from "@/lib/asr";
import type { JobRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/episodes/:id/transcribe — queue a local-Whisper transcription
 * job (Slice 2). Returns 202 + job; poll GET /api/jobs/:id for progress.
 * The heavy lifting runs async in-process; the job row is the source of
 * truth (resumable contract for the production queue swap).
 */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const store = getStore();
  const episode = store.episodes.find((e) => e.id === id);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");
  if (!episode.rights) {
    return jsonError("Rights not recorded for this episode — Rule 1 blocks processing until rights/proof are on file.", 422, "rights_required");
  }
  if (!episode.storedFileName) {
    const youtube = episode.sourceType === "youtube" || episode.external?.provider === "youtube";
    return jsonError(
      youtube
        ? "This YouTube import is metadata-only (Rule 2: no ripping). If you own the video, export the original from YouTube Studio, then upload or attach it before transcribing. A YouTube link alone cannot produce clips."
        : "No uploaded file for this episode. Links are metadata-only (Rule 2: no ripping) — upload the recording to transcribe it.",
      422,
      "upload_required",
    );
  }
  const active = store.jobs.find(
    (j) => j.episodeId === episode.id && j.type === "transcribe" && (j.status === "queued" || j.status === "running"),
  );
  if (active) {
    return NextResponse.json(
      { error: "job_active", message: "A transcription job is already running for this episode.", job: active },
      { status: 409 },
    );
  }

  const at = nowIso();
  const job: JobRecord = {
    id: newId("job"),
    type: "transcribe",
    episodeId: episode.id,
    workspaceId: episode.workspaceId,
    status: "queued",
    message: "Queued.",
    createdAt: at,
    updatedAt: at,
  };
  store.jobs.push(job);
  saveStore();

  void runTranscriptionJob(job.id);
  return NextResponse.json({ job }, { status: 202 });
}
