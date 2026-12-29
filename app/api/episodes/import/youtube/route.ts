import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, parseRights, readJsonBody, rightsRequiredResponse, toStr } from "@/lib/server-http";
import { ImportError, youtubeImportMeta } from "@/lib/importers";
import type { FormatProfile, SourceVideo } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const FORMATS: FormatProfile[] = ["talking-head", "two-person", "screen"];

/**
 * POST /api/episodes/import/youtube — metadata import ONLY (Rule 2).
 * Saves title/thumbnail/channel/embed reference via official YouTube
 * oEmbed (or Data API when YOUTUBE_API_KEY is set), then the owner
 * attaches the original file (upload or Drive) via the attach endpoint.
 * Body: { url, workspaceId, title?, formatProfile?, rights... }
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const rights = parseRights((k) => body[k]);
  if (!rights) return rightsRequiredResponse();

  const workspace = store.workspaces.find((w) => w.id === toStr(body.workspaceId));
  if (!workspace) return jsonError("Unknown workspaceId.", 400, "unknown_workspace");

  const input = toStr(body.url) ?? "";
  if (!input) return jsonError("Paste a YouTube link.", 400, "invalid_youtube_url");

  try {
    const external = await youtubeImportMeta(input);
    const formatRaw = toStr(body.formatProfile) as FormatProfile | null;
    const ep: SourceVideo = {
      id: newId("ep"),
      workspaceId: workspace.id,
      title: toStr(body.title) ?? external.title ?? `YouTube ${external.externalId}`,
      sourceType: "youtube",
      sourceUrl: external.webUrl,
      youtubeVideoId: external.externalId,
      external,
      durationSec: external.durationSec,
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
      `YouTube metadata import “${ep.title}” (${external.externalId}) — attach the original file to process. Rights: ${rights.basis}.`,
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
