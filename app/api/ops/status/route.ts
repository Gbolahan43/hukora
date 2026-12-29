import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { OPERATOR_COOKIE } from "@/lib/operator";

export const dynamic = "force-dynamic";


export async function GET() {
  const pin = process.env.HUKORA_OPERATOR_PIN;
  const authed = Boolean(pin) && (await cookies()).get(OPERATOR_COOKIE)?.value === pin;
  return NextResponse.json({ authRequired: Boolean(pin), authed });
}
