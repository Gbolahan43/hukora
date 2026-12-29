import { NextResponse } from "next/server";
import { readJsonBody, toStr } from "@/lib/server-http";
import { OPERATOR_COOKIE } from "@/lib/operator";

export const dynamic = "force-dynamic";

/** POST /api/ops/unlock { pin } — sets the operator session cookie. */
export async function POST(req: Request) {
  const pin = process.env.HUKORA_OPERATOR_PIN;
  if (!pin) return NextResponse.json({ ok: true, authRequired: false });
  const body = await readJsonBody(req);
  const given = toStr(body?.pin) ?? "";
  if (given !== pin) {
    return NextResponse.json({ ok: false, message: "Wrong PIN." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, authRequired: true });
  res.cookies.set(OPERATOR_COOKIE, pin, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
