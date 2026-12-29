import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { episodeUploadDir, getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, parseRights, readJsonBody, rightsRequiredResponse, toStr } from "@/lib/server-http";
import { ImportError, downloadUrlToFile, vimeoOwnedVideo, vimeoVideoIdFromUrl } from "@/lib/importers";
import { planCapLabel, planCapSec } from "@/lib/rubric";
import { probeMedia, type MediaProbe } from "@/lib/media";
import type { FormatProfile, SourceVideo } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024 * 1024;
const FORMATS: FormatProfile[] = ["talking-head", "two-person", "screen"];

/**
 * POST /api/episodes/import/vimeo — official Vimeo API, owned videos only.
 * If the account/plan exposes no downloadable file, we say so (422) and
 * point at Drive instead of falling back to any downloader.
 * Body: { url|videoId, workspaceId, title?, formatProfile?, rights... }
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const rights = parseRights((k) => body[k]);
  if (!rights) return rightsRequiredResponse();

  const workspace = store.workspaces.find((w) => w.id === toStr(body.workspaceId));
  if (!workspace) return jsonError("Unknown workspaceId.", 400, "unknown_workspace");

  const input = toStr(body.url) ?? toStr(body.videoId) ?? "";
  const videoId = vimeoVideoIdFromUrl(input);
  if (!videoId) return jsonError("Paste a Vimeo video link (or its numeric ID).", 400, "invalid_vimeo_url");

  try {
    const meta = await vimeoOwnedVideo(videoId);
    if (!meta.downloadUrl) {
      return NextResponse.json(
        {
          error: "vimeo_no_download",
          message:
            "Vimeo returned no downloadable file for this video — your plan or the video's download settings don't expose one through the API. Share the original via Google Drive instead (Drive import), or enable downloads on the Vimeo video and retry.",
        },
        { status: 422 },
      );
    }
    if (meta.durationSec !== undefined && meta.durationSec > planCapSec(workspace.plan)) {
      return NextResponse.json(
        {
          error: "over_cap",
          message: `This video is ${Math.round(meta.durationSec / 60)} min — over the ${planCapLabel(workspace.plan)} per-video cap for the ${workspace.plan} plan.`,
          capSec: planCapSec(workspace.plan),
          upgradePath: workspace.plan === "free" ? "creator" : workspace.plan === "creator" ? "growth" : "dfy",
        },
        { status: 422 },
      );
    }

    const epId = newId("ep");
    const dir = episodeUploadDir(epId);
    const storedFileName = "source.mp4";
    const target = path.join(dir, storedFileName);
    try {
      await downloadUrlToFile(meta.downloadUrl, target, MAX_BYTES, "Vimeo download failed");
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw e;
    }

    const probe = await probeMedia(target).catch((): MediaProbe => ({ hasVideo: true, hasAudio: true }));
    const formatRaw = toStr(body.formatProfile) as FormatProfile | null;
    const ep: SourceVideo = {
      id: epId,
      workspaceId: workspace.id,
      title: toStr(body.title) ?? meta.name,
      sourceType: "vimeo",
      external: {
        provider: "vimeo",
        externalId: videoId,
        webUrl: meta.webUrl,
        title: meta.name,
        thumbnailUrl: meta.thumbnailUrl,
        durationSec: meta.durationSec,
      },
      fileName: `${videoId}.mp4`,
      storedFileName,
      durationSec: probe.durationSec ?? meta.durationSec,
      width: probe.width ?? meta.downloadWidth,
      height: probe.height ?? meta.downloadHeight,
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
      `Vimeo import “${ep.title}” (owned video ${videoId}) — rights: ${rights.basis}.`,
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
