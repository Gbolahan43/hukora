import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { episodeUploadDir, getStore, logAudit, saveStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";
import { planCapLabel, planCapSec } from "@/lib/rubric";
import { probeMedia, type MediaProbe } from "@/lib/media";

export const dynamic = "force-dynamic";

const ALLOWED_EXT = new Set([".mp4", ".mov", ".webm", ".mkv", ".mp3", ".wav", ".m4a", ".ogg", ".opus"]);
const MAX_BYTES = 512 * 1024 * 1024;

/**
 * POST /api/episodes/:id/attach (multipart) — attach the owner's original
 * file to a metadata-imported episode (the YouTube flow: link first,
 * file second; never a downloader). Rights were gated at import time.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const store = getStore();
  const episode = store.episodes.find((e) => e.id === id);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");
  if (episode.storedFileName) {
    return jsonError("This episode already has its source file attached.", 409, "already_has_file");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("multipart/form-data required.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("No file provided (field: file).");
  if (file.size > MAX_BYTES) return jsonError("File exceeds the 512 MB slice cap.", 413, "too_large");
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    return jsonError(`Unsupported file type ${ext || "(none)"}.`, 415, "bad_type");
  }

  const dir = episodeUploadDir(episode.id);
  const storedFileName = `source${ext}`;
  const target = path.join(dir, storedFileName);
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));

  const probe = await probeMedia(target).catch((): MediaProbe => ({ hasVideo: false, hasAudio: false }));
  const workspace = store.workspaces.find((w) => w.id === episode.workspaceId);
  if (workspace && probe.durationSec !== undefined && probe.durationSec > planCapSec(workspace.plan)) {
    fs.rmSync(target, { force: true });
    return NextResponse.json(
      {
        error: "over_cap",
        message: `This file is ${Math.round(probe.durationSec / 60)} min — over the ${planCapLabel(workspace.plan)} per-video cap for the ${workspace.plan} plan.`,
        capSec: planCapSec(workspace.plan),
        upgradePath: workspace.plan === "free" ? "creator" : workspace.plan === "creator" ? "growth" : "dfy",
      },
      { status: 422 },
    );
  }

  episode.storedFileName = storedFileName;
  episode.fileName = file.name;
  if (probe.durationSec !== undefined) episode.durationSec = probe.durationSec;
  if (probe.width) episode.width = probe.width;
  if (probe.height) episode.height = probe.height;

  logAudit(
    store,
    episode.workspaceId,
    "operator",
    "episode.file_attached",
    "episode",
    episode.id,
    `Original file attached to “${episode.title}” (${file.name}, ${Math.round(file.size / 1024)} KB${probe.durationSec ? `, ${Math.round(probe.durationSec)}s probed` : ""}).`,
  );
  saveStore();
  return NextResponse.json({ episode }, { status: 201 });
}
