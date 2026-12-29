import { NextResponse } from "next/server";
import { getStore, logAudit, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/episodes/:id/transcript { segments: [{id, speaker, text}] }
 * Editor saves: speaker relabels + text corrections (F3.2/F3.4). Every
 * save is audited — corrections are training signal, not silent edits.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body || !Array.isArray(body.segments)) {
    return jsonError("Body { segments: [{id, speaker, text}] } required.");
  }
  const store = getStore();
  const episode = store.episodes.find((e) => e.id === id);
  if (!episode) return jsonError("Episode not found.", 404, "not_found");

  let updated = 0;
  for (const raw of body.segments as Array<Record<string, unknown>>) {
    const segId = toStr(raw.id);
    const seg = store.transcriptSegments.find((s) => s.id === segId && s.videoId === episode.id);
    if (!seg) continue;
    const speaker = toStr(raw.speaker);
    const text = toStr(raw.text);
    if (speaker) seg.speaker = speaker.slice(0, 40);
    if (text) seg.text = text.slice(0, 4000);
    updated += 1;
  }
  if (!updated) return jsonError("No matching segments to update.", 400, "no_matches");

  logAudit(
    store,
    episode.workspaceId,
    "operator",
    "transcript.edited",
    "episode",
    episode.id,
    `Transcript edited for “${episode.title}” — ${updated} segment(s) updated (speaker labels / corrections).`,
  );
  saveStore();

  const segments = store.transcriptSegments
    .filter((s) => s.videoId === episode.id)
    .sort((a, b) => a.startSec - b.startSec);
  return NextResponse.json({ segments, updated });
}
