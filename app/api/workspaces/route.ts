import { NextResponse } from "next/server";
import { getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, readJsonBody, toStr } from "@/lib/server-http";
import type { PlanId, Workspace } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const PLANS: PlanId[] = ["free", "creator", "growth", "dfy"];

export async function GET() {
  const store = getStore();
  return NextResponse.json({ workspaces: store.workspaces });
}

/** POST /api/workspaces { name, niche?, plan? } — operator creates a client workspace. */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body) return jsonError("JSON body required.");
  const name = toStr(body.name);
  if (!name) return jsonError("Workspace name is required.");
  const planRaw = toStr(body.plan) as PlanId | null;
  const plan: PlanId = planRaw && PLANS.includes(planRaw) ? planRaw : "dfy";

  const store = getStore();
  const ws: Workspace = {
    id: newId("ws"),
    name,
    niche: toStr(body.niche) ?? "",
    plan,
    platformConnections: {},
    consentFlags: { trainingOptIn: false },
    createdAt: nowIso(),
  };
  store.workspaces.push(ws);
  logAudit(store, ws.id, "operator", "workspace.created", "workspace", ws.id, `Workspace “${name}” created (plan: ${plan}).`);
  saveStore();
  return NextResponse.json({ workspace: ws }, { status: 201 });
}
