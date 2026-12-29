import { NextResponse } from "next/server";
import { getStore, logAudit, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";

export const dynamic = "force-dynamic";

/** PATCH /api/trends/:id { episodeId } — mark a trend as used for an episode (Radar → pipeline). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const episodeId = toStr(body.episodeId);
  if (!episodeId) return jsonError("episodeId is required.", 422, "episode_required");

  const store = getStore();
  const trend = store.trends.find((t) => t.id === id);
  if (!trend) return jsonError("Trend not found.", 404, "not_found");
  const episode = store.episodes.find((e) => e.id === episodeId);
  if (!episode) return jsonError("Episode not found.", 404, "episode_not_found");

  trend.usedForEpisodeId = episodeId;
  logAudit(
    store,
    trend.workspaceId,
    "operator",
    "trend.used",
    "trend",
    trend.id,
    `Trend “${trend.title}” linked to episode “${episode.title}”.`,
  );
  saveStore();
  return NextResponse.json({ trend });
}
