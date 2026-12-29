import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { episodeUploadDir, getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, parseRights, readJsonBody, rightsRequiredResponse, toStr } from "@/lib/server-http";
import { ImportError, driveDownloadToFile, driveFileIdFromUrl, driveGetMetadata } from "@/lib/importers";
import { planCapLabel, planCapSec } from "@/lib/rubric";
import { probeMedia, type MediaProbe } from "@/lib/media";
import type { FormatProfile, SourceVideo } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024 * 1024;
const FORMATS: FormatProfile[] = ["talking-head", "two-person", "screen"];
const MIME_EXT: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/x-matroska": ".mkv",
  "video/x-msvideo": ".avi",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/mp4": ".m4a",
  "audio/ogg": ".ogg",
  "audio/opus": ".opus",
};

/**
 * POST /api/episodes/import/drive — official Drive API download of a file
 * the rights gate covers, then the normal upload pipeline (probe etc.).
 * Body: { url|fileId, workspaceId, title?, formatProfile?, language?,
 *         rightsBasis, rightsProofNote?, attestedBy?, attested }
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const rights = parseRights((k) => body[k]);
  if (!rights) return rightsRequiredResponse();

  const workspace = store.workspaces.find((w) => w.id === toStr(body.workspaceId));
  if (!workspace) return jsonError("Unknown workspaceId.", 400, "unknown_workspace");

  const input = toStr(body.url) ?? toStr(body.fileId) ?? "";
  const fileId = driveFileIdFromUrl(input);
  if (!fileId) return jsonError("Paste a Google Drive file link (or file ID).", 400, "invalid_drive_url");

  try {
    const meta = await driveGetMetadata(fileId);
    const isVideo = meta.mimeType.startsWith("video/");
    const isAudio = meta.mimeType.startsWith("audio/");
    if (!isVideo && !isAudio) {
      return jsonError(`Drive file “${meta.name}” is ${meta.mimeType} — import is for recordings (video/audio).`, 422, "not_media");
    }
    if (meta.size !== undefined && meta.size > MAX_BYTES) {
      return jsonError(`File is ${Math.round(meta.size / 1048576)} MB — over the ${MAX_BYTES / 1048576} MB import cap for this slice.`, 413, "too_large");
    }
    if (meta.durationSec !== undefined && meta.durationSec > planCapSec(workspace.plan)) {
      return NextResponse.json(
        {
          error: "over_cap",
          message: `This video is ${Math.round(meta.durationSec / 60)} min — over the ${planCapLabel(workspace.plan)} per-video cap for the ${workspace.plan} plan. Upgrade the plan or split the recording.`,
          capSec: planCapSec(workspace.plan),
          upgradePath: workspace.plan === "free" ? "creator" : workspace.plan === "creator" ? "growth" : "dfy",
        },
        { status: 422 },
      );
    }

    const epId = newId("ep");
    const dir = episodeUploadDir(epId);
    const cleanName = path.basename(meta.name);
    const nameExt = path.extname(cleanName).toLowerCase();
    const ext = MIME_EXT[meta.mimeType] ?? (nameExt && nameExt.length <= 5 ? nameExt : isVideo ? ".mp4" : ".mp3");
    const storedFileName = `source${ext}`;
    const target = path.join(dir, storedFileName);
    try {
      await driveDownloadToFile(fileId, target, MAX_BYTES);
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw e;
    }

    const probe = await probeMedia(target).catch((): MediaProbe => ({ hasVideo: isVideo, hasAudio: isAudio }));
    const formatRaw = toStr(body.formatProfile) as FormatProfile | null;
    const ep: SourceVideo = {
      id: epId,
      workspaceId: workspace.id,
      title: toStr(body.title) ?? cleanName.replace(/\.[^.]+$/, ""),
      sourceType: "drive",
      external: {
        provider: "drive",
        externalId: fileId,
        webUrl: meta.webUrl,
        title: meta.name,
        thumbnailUrl: meta.thumbnailUrl,
        durationSec: meta.durationSec,
      },
      fileName: cleanName,
      storedFileName,
      durationSec: probe.durationSec ?? meta.durationSec,
      width: probe.width ?? meta.width,
      height: probe.height ?? meta.height,
      formatProfile: formatRaw && FORMATS.includes(formatRaw) ? formatRaw : "two-person",
      language: toStr(body.language) ?? "en",
      status: "ingested",
      rights,
      origin: "ingest",
      createdAt: nowIso(),
    };
    store.episodes.push(ep);
    logAudit(
      store,
      workspace.id,
      "operator",
      "episode.imported",
      "episode",
      ep.id,
      `Drive import “${ep.title}” (${cleanName}, ${Math.round((meta.size ?? 0) / 1048576)} MB) — rights: ${rights.basis}.`,
    );
    saveStore();
    return NextResponse.json({ episode: ep }, { status: 201 });
  } catch (e) {
    if (e instanceof ImportError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
    }
    throw e;
  }
}
