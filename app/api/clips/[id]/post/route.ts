import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";
import { extractYouTubeId } from "@/lib/youtube";
import type { PlatformId, PlatformPost } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const PLATFORMS: PlatformId[] = ["youtube-shorts", "tiktok", "instagram-reels"];

/**
 * POST /api/clips/:id/post — mark a clip published (F7.2 prerequisite).
 * Body: { platform, url?, externalPostId?, title?, publishedAt? }
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();

  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");

  // Rule 5: a human approves before anything posts (no auto-publishing).
  if (clip.status !== "approved" && clip.status !== "posted" && body.force !== true) {
    return jsonError(
      "Rule 5 — human approval required before posting. Approve the clip first (Clips panel → Approve clip), or send {force:true} to override deliberately.",
      422,
      "approval_required",
    );
  }

  const platformRaw = toStr(body.platform) as PlatformId | null;
  const platform: PlatformId =
    platformRaw && PLATFORMS.includes(platformRaw) ? platformRaw : "youtube-shorts";
  const url = toStr(body.url) ?? undefined;
  let externalPostId = toStr(body.externalPostId) ?? undefined;
  if (!externalPostId && url && platform === "youtube-shorts") {
    externalPostId = extractYouTubeId(url) ?? undefined;
  }

  const chosenHook = store.hooks.find((h) => h.clipId === clip.id && h.chosen);
  const post: PlatformPost = {
    id: newId("post"),
    clipId: clip.id,
    platform,
    externalPostId,
    url,
    publishedAt: toStr(body.publishedAt) ?? nowIso(),
    title: toStr(body.title) ?? clip.title,
    hookVariantId: chosenHook?.id,
  };
  store.posts.push(post);
  clip.status = "posted";

  logAudit(
    store,
    clip.workspaceId,
    "operator",
    "clip.posted",
    "clip",
    clip.id,
    `“${clip.title}” posted to ${platform}${externalPostId ? ` (${externalPostId})` : ""}.`,
  );
  saveStore();

  return NextResponse.json({ post, clip }, { status: 201 });
}
