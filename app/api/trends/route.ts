import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, SAMPLE_WORKSPACE_ID, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";
import type { TrendRecord } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

/**
 * Trend Radar inbox (Slice 7).
 * GET  /api/trends?workspaceId=          → { trends } newest first
 * POST /api/trends {title, sourceUrl?, note?, tags?, workspaceId?}
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const workspaceId = url.searchParams.get("workspaceId") ?? SAMPLE_WORKSPACE_ID;
  const store = getStore();
  const trends = store.trends
    .filter((t) => t.workspaceId === workspaceId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ trends });
}

export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const title = toStr(body.title);
  if (!title) return jsonError("title is required.", 422, "title_required");
  const workspaceId = toStr(body.workspaceId) ?? SAMPLE_WORKSPACE_ID;

  const store = getStore();
  if (!store.workspaces.some((w) => w.id === workspaceId)) {
    return jsonError("Workspace not found.", 404, "workspace_not_found");
  }
  const tags = Array.isArray(body.tags)
    ? (body.tags as unknown[]).map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
    : typeof body.tags === "string"
      ? body.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12)
      : [];

  const trend: TrendRecord = {
    id: newId("trend"),
    workspaceId,
    title: title.slice(0, 200),
    sourceUrl: toStr(body.sourceUrl) ?? undefined,
    note: toStr(body.note) ?? undefined,
    tags,
    createdAt: nowIso(),
  };
  store.trends.push(trend);
  logAudit(store, workspaceId, "operator", "trend.captured", "trend", trend.id, `Trend captured: “${trend.title}”.`);
  saveStore();
  return NextResponse.json({ trend }, { status: 201 });
}
