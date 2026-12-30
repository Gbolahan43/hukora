import { NextResponse } from "next/server";
import { getStore, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody } from "@/lib/server-http";
import { runExportJob } from "@/lib/render";
import type { JobRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/clips/:id/export — queue the 9:16 render (basic Slice 3).
 * Guards: clip + episode exist, rights on file (Rule 1), source file
 * attached. Returns 202 + job; poll GET /api/jobs/:id.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = (await readJsonBody(req)) ?? {};
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");
  const episode = store.episodes.find((e) => e.id === clip.videoId);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");
  if (!episode.rights) {
    return jsonError("Rights not recorded for this episode — Rule 1 blocks rendering.", 422, "rights_required");
  }
  if (!episode.storedFileName) {
    const youtube = episode.sourceType === "youtube" || episode.external?.provider === "youtube";
    return jsonError(
      youtube
        ? "No source file for this YouTube episode. Export the original from YouTube Studio (if you own it), attach it here, then export — links are metadata-only (Rule 2)."
        : "No source file attached to this episode yet.",
      422,
      "upload_required",
    );
  }
  const active = store.jobs.find(
    (j) => j.type === "export" && j.clipId === clip.id && (j.status === "queued" || j.status === "running"),
  );
  if (active) {
    return NextResponse.json(
      { error: "export_active", message: "An export is already rendering for this clip.", job: active },
      { status: 409 },
    );
  }

  // Rule 3 gate: no original-value layer → operator must consciously force it.
  if (clip.originalValueStatus === "fail" && body.force !== true) {
    return jsonError(
      `Rule 3 — original-value gate: this clip has no commentary/teaching layer yet. ${(clip.originalValueReasons ?? []).join(" ")} Re-send with { "force": true } to export anyway.`,
      422,
      "original_value_required",
    );
  }

  const at = nowIso();
  const job: JobRecord = {
    id: newId("job"),
    type: "export",
    episodeId: episode.id,
    clipId: clip.id,
    workspaceId: clip.workspaceId,
    status: "queued",
    message: "Queued.",
    createdAt: at,
    updatedAt: at,
  };
  if (body.voiceover === true) job.voiceover = true;
  store.jobs.push(job);
  saveStore();

  void runExportJob(job.id);
  return NextResponse.json({ job }, { status: 202 });
}
