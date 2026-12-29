import { NextResponse } from "next/server";
import { getStore, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";
import { runVoiceoverJob } from "@/lib/script-studio";
import type { JobRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/clips/:id/script/voiceover — synthesize the script to a
 * Piper voiceover WAV (data/exports/<clipId>/voiceover.wav) via a 202
 * job. Re-exporting with {voiceover:true} muxes it over the clip.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");
  const script = store.scripts.find((s) => s.clipId === id);
  if (!script) {
    return jsonError("No script for this clip yet — draft one in Script Studio first.", 422, "script_required");
  }
  const active = store.jobs.find(
    (j) => j.type === "voiceover" && j.clipId === clip.id && (j.status === "queued" || j.status === "running"),
  );
  if (active) {
    return NextResponse.json(
      { error: "voiceover_active", message: "A voiceover is already synthesizing for this clip.", job: active },
      { status: 409 },
    );
  }

  const at = nowIso();
  const job: JobRecord = {
    id: newId("job"),
    type: "voiceover",
    episodeId: clip.videoId,
    clipId: clip.id,
    workspaceId: clip.workspaceId,
    status: "queued",
    message: "Queued.",
    createdAt: at,
    updatedAt: at,
  };
  store.jobs.push(job);
  saveStore();

  void runVoiceoverJob(job.id);
  return NextResponse.json({ job }, { status: 202 });
}
