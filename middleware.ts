import { NextResponse, type NextRequest } from "next/server";

/**
 * Operator gate (Slice 1). Active only when HUKORA_OPERATOR_PIN is set:
 * mutating API calls then require the hk_operator cookie (set via
 * POST /api/ops/unlock from the /ops console). Unset = open local/dev mode.
 */
export const config = {
  matcher: ["/ops/:path*", "/api/:path*"],
};

const PUBLIC_API = new Set(["/api/health", "/api/ops/status", "/api/ops/unlock"]);

export function middleware(req: NextRequest) {
  const pin = process.env.HUKORA_OPERATOR_PIN;
  if (!pin) return NextResponse.next();
  const path = req.nextUrl.pathname;
  if (!path.startsWith("/api")) return NextResponse.next(); // /ops renders its own PIN gate
  if (PUBLIC_API.has(path)) return NextResponse.next();
  if (req.cookies.get("hk_operator")?.value === pin) return NextResponse.next();
  return NextResponse.json(
    { error: "unauthorized", message: "Operator PIN required. Unlock at /ops." },
    { status: 401 },
  );
}
