import { NextResponse } from "next/server";
import { getStore, logAudit, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, round1, toNum, toStr } from "@/lib/server-http";
import { assessOriginalValue } from "@/lib/similarity";
import { captionStyleErrors, defaultCaptionStyle, normalizeCaptionStyle } from "@/lib/captions";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/clips/:id { title?, startSec?, endSec?, captionStyle?, ... } —
 * operator trims a suggested clip (F4.6: every edit logged; operator edits
 * are training signal). Changing timing or the Caption Studio style
 * invalidates any previous export. Caption changes are refused while an
 * export is actively rendering.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");

  const hasCaptionStyleInput = Object.prototype.hasOwnProperty.call(body, "captionStyle");
  if (hasCaptionStyleInput) {
    const errors = captionStyleErrors(body.captionStyle);
    if (errors.length) return jsonError(errors.join(" "), 422, "invalid_caption_style");
    const activeExport = store.jobs.find(
      (j) => j.type === "export" && j.clipId === clip.id && (j.status === "queued" || j.status === "running"),
    );
    if (activeExport) {
      return NextResponse.json(
        {
          error: "export_active",
          message: "An export is already rendering for this clip; wait for it to finish before changing the caption style.",
          job: activeExport,
        },
        { status: 409 },
      );
    }
  }

  const title = toStr(body.title);
  const selectedHook = toStr(body.selectedHook);
  const characterPrompt = toStr(body.characterPrompt);
  const startSec = toNum(body.startSec);
  const endSec = toNum(body.endSec);
  const nextStart = startSec ?? clip.startSec;
  const nextEnd = endSec ?? clip.endSec;
  if (nextEnd <= nextStart) return jsonError("endSec must be after startSec.");

  const changes: string[] = [];
  if (title && title !== clip.title) {
    changes.push(`title “${clip.title}” → “${title}”`);
    clip.title = title;
  }
  if (characterPrompt !== null) {
    const next = characterPrompt.slice(0, 300) || undefined;
    if (next !== clip.characterPrompt) {
      changes.push("character description updated (locked for Video Studio)");
      clip.characterPrompt = next;
    }
  }
  if (body.scheduledAt === null) {
    if (clip.scheduledAt) { changes.push(`schedule cleared (was ${clip.scheduledAt})`); clip.scheduledAt = null; }
  } else {
    const sched = toStr(body.scheduledAt);
    if (sched) {
      if (Number.isNaN(Date.parse(sched))) return jsonError("scheduledAt must be an ISO date/time.", 422, "invalid_schedule");
      if (sched !== clip.scheduledAt) { changes.push(`scheduled for ${sched}`); clip.scheduledAt = sched; }
    }
  }
  if (body.approve === true && clip.status !== "posted") {
    clip.status = "approved";
    clip.approvedAt = nowIso();
    changes.push("approved for posting (Rule 5)");
  }
  if (selectedHook && selectedHook !== clip.selectedHook) {
    changes.push(`hook → “${selectedHook.slice(0, 48)}…”`);
    clip.selectedHook = selectedHook;
  }
  if (hasCaptionStyleInput) {
    const next = normalizeCaptionStyle(body.captionStyle);
    const current = clip.captionStyle ?? defaultCaptionStyle();
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      clip.captionStyle = next;
      if (clip.exportStatus === "ready") clip.exportStatus = "none";
      changes.push(`caption style → ${next.font} / ${next.animation} (${next.preset})`);
    }
  }
  if (startSec !== null || endSec !== null) {
    changes.push(`timing ${round1(clip.startSec)}–${round1(clip.endSec)}s → ${round1(nextStart)}–${round1(nextEnd)}s`);
    clip.startSec = nextStart;
    clip.endSec = nextEnd;
    clip.durationSec = Math.round(nextEnd - nextStart);
    if (clip.exportStatus === "ready") clip.exportStatus = "none";
    const ov = assessOriginalValue(
      store.transcriptSegments
        .filter((sg) => sg.videoId === clip.videoId && sg.endSec > nextStart && sg.startSec < nextEnd)
        .map((sg) => sg.text)
        .join(" "),
    );
    clip.originalValueStatus = ov.status;
    clip.originalValueReasons = ov.reasons;
  }
  if (!changes.length) return jsonError("Nothing to update.");

  logAudit(store, clip.workspaceId, "operator", "clip.edited", "clip", clip.id, `“${clip.title}” adjusted — ${changes.join("; ")}.`);
  saveStore();
  return NextResponse.json({ clip });
}
