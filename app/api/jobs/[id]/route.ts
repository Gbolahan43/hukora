import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const job = getStore().jobs.find((j) => j.id === id);
  if (!job) return jsonError("Job not found.", 404, "not_found");
  return NextResponse.json({ job });
}
