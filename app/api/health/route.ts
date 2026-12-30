import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = getStore();
  return NextResponse.json({
    ok: true,
    service: "hukora-api",
    slice: "v1-slice-1-ingest-ledger",
    counts: {
      workspaces: store.workspaces.length,
      episodes: store.episodes.length,
      clips: store.clips.length,
      snapshots: store.snapshots.length,
    },
    youtubeApiKeyPresent: Boolean(process.env.YOUTUBE_API_KEY),
    deepseekApiKeyPresent: Boolean(process.env.DEEPSEEK_API_KEY),
    anthropicApiKeyPresent: Boolean(process.env.ANTHROPIC_API_KEY),
    operatorPinRequired: Boolean(process.env.HUKORA_OPERATOR_PIN),
  });
}
