import { NextResponse } from "next/server";
import { getStore, SAMPLE_WORKSPACE_ID } from "@/lib/store";
import { jsonError, readJsonBody } from "@/lib/server-http";
import { buildDigest } from "@/lib/digest";

export const dynamic = "force-dynamic";

/**
 * POST /api/digest/email { workspaceId?, days? } — send the weekly
 * digest via AWS SES. Gated: 501 ses_not_configured until AWS_SES_FROM
 * (+ credentials with ses:SendEmail) is set; the GET preview works now.
 */
export async function POST(req: Request) {
  const body = (await readJsonBody(req)) ?? {};
  const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : SAMPLE_WORKSPACE_ID;
  const days = typeof body.days === "number" ? Math.min(90, Math.max(1, Math.round(body.days))) : 7;
  const digest = buildDigest(getStore(), workspaceId, days);

  if (!process.env.AWS_SES_FROM) {
    return NextResponse.json(
      {
        error: "ses_not_configured",
        message:
          "Email sending isn't configured yet. Set AWS_SES_FROM (a verified SES identity) plus AWS credentials/role with ses:SendEmail, then retry — the digest preview (GET /api/digest) works right now.",
        digest,
      },
      { status: 501 },
    );
  }
  return jsonError(
    "SES identity found but sending is not wired in this build — use the digest preview and send manually for now.",
    501,
    "ses_not_wired",
  );
}
