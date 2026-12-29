import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";
import { applyTextToScript, composeScriptText, draftScript } from "@/lib/script-studio";
import type { ScriptRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * Script Studio (Slice 4) — per-clip original-value script.
 * GET    /api/clips/:id/script            → { script }
 * POST   /api/clips/:id/script            → draft from transcript (409 if one exists, {regenerate:true} to redo)
 * PATCH  /api/clips/:id/script {hook?,points?,cta?,fullText?,status?,disclosureRequired?}
 */

type Ctx = { params: Promise<{ id: string }> };

function findScript(store: ReturnType<typeof getStore>, clipId: string): ScriptRecord | undefined {
  return store.scripts.find((s) => s.clipId === clipId);
}

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const store = getStore();
  if (!store.clips.some((c) => c.id === id)) return jsonError("Clip not found.", 404, "not_found");
  const script = findScript(store, id);
  if (!script) return jsonError("No script drafted for this clip yet.", 404, "script_not_drafted");
  return NextResponse.json({ script });
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = (await readJsonBody(req)) ?? {};
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");

  const existing = findScript(store, id);
  if (existing && body.regenerate !== true) {
    return NextResponse.json(
      { error: "script_exists", message: "A script already exists for this clip — send {regenerate:true} to redraft.", script: existing },
      { status: 409 },
    );
  }

  const windowSegments = store.transcriptSegments
    .filter((s) => s.videoId === clip.videoId && s.endSec > clip.startSec && s.startSec < clip.endSec)
    .sort((a, b) => a.startSec - b.startSec);
  if (!windowSegments.length) {
    return jsonError("No transcript overlap for this clip — transcribe the episode first.", 422, "transcript_required");
  }

  const draft = draftScript(clip, windowSegments);
  const at = nowIso();
  let script: ScriptRecord;
  if (existing) {
    Object.assign(existing, draft, { updatedAt: at });
    script = existing;
  } else {
    script = { id: newId("script"), ...draft, createdAt: at, updatedAt: at };
    store.scripts.push(script);
    clip.scriptId = script.id;
  }

  logAudit(
    store,
    clip.workspaceId,
    "operator",
    existing ? "script.redrafted" : "script.drafted",
    "clip",
    clip.id,
    `${existing ? "Re-drafted" : "Drafted"} script for “${clip.title}” from its transcript (Slice 4) — operator approval required before use.`,
  );
  saveStore();
  return NextResponse.json({ script }, { status: 201 });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const store = getStore();
  const clip = store.clips.find((c) => c.id === id);
  if (!clip) return jsonError("Clip not found.", 404, "not_found");
  const script = findScript(store, id);
  if (!script) return jsonError("No script drafted for this clip yet.", 404, "script_not_drafted");

  const hook = toStr(body.hook);
  const cta = toStr(body.cta);
  const fullText = toStr(body.fullText);
  const points = Array.isArray(body.points)
    ? (body.points as unknown[]).map((p) => String(p).slice(0, 500)).filter(Boolean)
    : null;
  const status = toStr(body.status);

  if (fullText) {
    applyTextToScript(script, fullText);
  } else if (hook || points || cta) {
    if (hook) script.hook = hook;
    if (points) script.points = points;
    if (cta) script.cta = cta;
    script.fullText = composeScriptText(script.hook, script.points, script.cta);
  }
  if (typeof body.disclosureRequired === "boolean") script.disclosureRequired = body.disclosureRequired;
  if (status === "approved" || status === "draft") script.status = status;
  script.updatedAt = nowIso();

  logAudit(
    store,
    clip.workspaceId,
    "operator",
    status === "approved" ? "script.approved" : "script.edited",
    "clip",
    clip.id,
    status === "approved"
      ? `Script for “${clip.title}” approved by operator (Rule 3 layer locked).`
      : `Script for “${clip.title}” edited in Script Studio.`,
  );
  saveStore();
  return NextResponse.json({ script });
}
