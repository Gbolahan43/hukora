import { NextResponse } from "next/server";
import { getStore, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody } from "@/lib/server-http";
import { planScenes, runStudioJob } from "@/lib/video-studio";
import { fluxConfigured, FLUX_COST_PER_IMAGE_USD } from "@/lib/flux";
import type { JobRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * Video Studio (Slice 5) — POST /api/clips/:id/studio { action }
 *  action "scenes"        → plan scenes from the clip's script (no render)
 *  action "render-draft"  → 202 job: local storyboard frames stitched ($0)
 *  action "generate"      → 202 job: FLUX1.1 [pro] still per scene
 *                           (~$0.04/image); 501 flux_not_configured w/o key
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await readJsonBody(req)) ?? {};
  const action = typeof body.action === "string" ? body.action : "scenes";
  const store = getStore();

  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");
  const script = store.scripts.find((s) => s.clipId === id);
  if (!script) {
    return jsonError("No script for this clip yet — draft one in Script Studio first.", 422, "script_required");
  }
  const scenes = planScenes(script, clip.characterPrompt);

  if (action === "scenes") {
    return NextResponse.json({ scenes });
  }
  if (action !== "render-draft" && action !== "generate") {
    return jsonError(`Unknown studio action "${action}".`, 422, "unknown_action");
  }
  const mode = action === "generate" ? "flux" : "draft";
  if (mode === "flux" && !fluxConfigured()) {
    return jsonError(
      "AI image generation isn't configured on this server yet. Set BFL_API_KEY (Black Forest Labs — FLUX1.1 [pro], ~$0.04/image) in .env.local, or use the local draft renderer which works without a key.",
      501,
      "flux_not_configured",
    );
  }
  const active = store.jobs.find(
    (j) => j.type === "video" && j.clipId === clip.id && (j.status === "queued" || j.status === "running"),
  );
  if (active) {
    return NextResponse.json(
      { error: "studio_active", message: "A Video Studio job is already running for this clip.", job: active },
      { status: 409 },
    );
  }

  const at = nowIso();
  const job: JobRecord = {
    id: newId("job"),
    type: "video",
    studioMode: mode,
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

  void runStudioJob(job.id);
  return NextResponse.json(
    {
      job,
      scenes,
      estimatedCostUsd: mode === "flux" ? Math.round(scenes.length * FLUX_COST_PER_IMAGE_USD * 100) / 100 : 0,
    },
    { status: 202 },
  );
}
