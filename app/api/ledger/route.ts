import { NextResponse } from "next/server";
import { buildLedger, getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** GET /api/ledger?workspaceId= — joined rows + completeness stats + audit tail. */
export async function GET(req: Request) {
  const store = getStore();
  const workspaceId = new URL(req.url).searchParams.get("workspaceId") ?? undefined;
  const { rows, stats, audit } = buildLedger(store, workspaceId);
  return NextResponse.json({ rows, stats, audit });
}
