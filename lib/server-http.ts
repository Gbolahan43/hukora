/** Small server-side HTTP helpers for API route handlers. */
import { NextResponse } from "next/server";
import type { RightsInfo } from "./ledger-types";

export function jsonError(message: string, status = 400, code = "bad_request") {
  return NextResponse.json({ error: code, message }, { status });
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await req.json();
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Coerce unknown input to a finite number, else null. */
export function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function toStr(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

/**
   * Rule 1 gate shared by every ingest path. `get` reads a field by name
   * from a JSON body or FormData. Returns null when basis/attestation fail.
   */
export function parseRights(get: (key: string) => unknown): RightsInfo | null {
  const basis = get("rightsBasis");
  const attested = get("attested");
  if (basis !== "recorded-by-me" && basis !== "written-permission") return null;
  if (!(attested === true || attested === "1")) return null;
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  return {
    basis,
    proofNote: s(get("rightsProofNote")),
    attestedBy: s(get("attestedBy")) ?? "operator",
    attestedAt: new Date().toISOString(),
  };
}

export function rightsRequiredResponse() {
  return NextResponse.json(
    {
      error: "rights_required",
      message:
        "Rights first: choose a rights basis (recorded by me / written permission), note the proof, and attest before ingest. No source, no render.",
    },
    { status: 422 },
  );
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
