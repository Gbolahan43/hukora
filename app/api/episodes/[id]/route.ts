import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const store = getStore();
  const episode = store.episodes.find((e) => e.id === id);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");
  const transcriptSegments = store.transcriptSegments
    .filter((s) => s.videoId === id)
    .sort((a, b) => a.startSec - b.startSec);
  const clips = store.clips.filter((c) => c.videoId === id);
  const clipIds = new Set(clips.map((c) => c.id));
  const scripts = (store.scripts ?? []).filter((s) => clipIds.has(s.clipId));
  return NextResponse.json({ episode, transcriptSegments, clips, scripts });
}
