import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { episodeUploadDir, getStore, logAudit, newId, nowIso, saveStore } from "@/lib/store";
import { jsonError, toStr } from "@/lib/server-http";
import { planCapLabel, planCapSec } from "@/lib/rubric";
import { probeMedia, type MediaProbe } from "@/lib/media";
import type { FormatProfile, RightsBasis, RightsInfo, SourceVideo } from "@/lib/ledger-types";

export const dynamic = "force-dynamic";

const FORMATS: FormatProfile[] = ["talking-head", "two-person", "screen"];
const ALLOWED_EXT = new Set([".mp4", ".mov", ".webm", ".mkv", ".mp3", ".wav", ".m4a", ".ogg", ".opus"]);
const MAX_BYTES = 512 * 1024 * 1024; // slice guard: multipart is buffered in RAM; production = S3 presigned upload

/**
 * POST /api/episodes/upload (multipart) — Slice 2 file ingest.
 * Rule 2: we only ever process files the user/owner uploaded — links are
 * metadata/research only, never downloaded.
 * Fields: file, workspaceId, title, formatProfile, language?,
 *         rightsBasis, rightsProofNote?, attestedBy?, attested=1
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("multipart/form-data required.");
  }
  const store = getStore();

  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("No file provided (field: file).");
  if (file.size > MAX_BYTES) {
    return jsonError("File exceeds the 512 MB slice cap. Larger files move to direct-to-storage upload in the production architecture.", 413, "too_large");
  }
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    return jsonError(`Unsupported file type ${ext || "(none)"}. Allowed: ${[...ALLOWED_EXT].join(" ")}`, 415, "bad_type");
  }

  const workspaceId = toStr(form.get("workspaceId"));
  const workspace = store.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) return jsonError("Unknown workspaceId.", 400, "unknown_workspace");

  const title = toStr(form.get("title")) ?? file.name.replace(/\.[^.]+$/, "");
  const formatRaw = toStr(form.get("formatProfile")) as FormatProfile | null;
  const formatProfile: FormatProfile =
    formatRaw && FORMATS.includes(formatRaw) ? formatRaw : "two-person";

  // Rule 1 — rights first (mirrors the URL-ingest gate in ../route.ts).
  const rightsBasis = toStr(form.get("rightsBasis")) as RightsBasis | null;
  const attested = form.get("attested") === "1" || form.get("attested") === "true";
  if (!rightsBasis || (rightsBasis !== "recorded-by-me" && rightsBasis !== "written-permission") || !attested) {
    return NextResponse.json(
      {
        error: "rights_required",
        message:
          "Rights first: choose a rights basis (recorded by me / written permission), note the proof, and attest before upload. No source, no render.",
      },
      { status: 422 },
    );
  }
  const rights: RightsInfo = {
    basis: rightsBasis,
    proofNote: toStr(form.get("rightsProofNote")) ?? undefined,
    attestedBy: toStr(form.get("attestedBy")) ?? "operator",
    attestedAt: nowIso(),
  };

  const epId = newId("ep");
  const dir = episodeUploadDir(epId);
  const storedFileName = `source${ext}`;
  const target = path.join(dir, storedFileName);
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));

  const probe = await probeMedia(target).catch((): MediaProbe => ({ hasVideo: false, hasAudio: false }));
  if (probe.durationSec !== undefined && probe.durationSec > planCapSec(workspace.plan)) {
    fs.rmSync(target, { force: true });
    return NextResponse.json(
      {
        error: "over_cap",
        message: `This file is ${Math.round(probe.durationSec / 60)} min — over the ${planCapLabel(workspace.plan)} per-video cap for the ${workspace.plan} plan. Upgrade the plan or split the recording.`,
        capSec: planCapSec(workspace.plan),
        upgradePath: workspace.plan === "free" ? "creator" : workspace.plan === "creator" ? "growth" : "dfy",
      },
      { status: 422 },
    );
  }

  const ep: SourceVideo = {
    id: epId,
    workspaceId: workspace.id,
    title,
    sourceType: "upload",
    fileName: file.name,
    storedFileName,
    durationSec: probe.durationSec,
    width: probe.width,
    height: probe.height,
    formatProfile,
    language: toStr(form.get("language")) ?? "en",
    status: "ingested",
    rights,
    origin: "ingest",
    createdAt: nowIso(),
  };
  store.episodes.push(ep);
  logAudit(
    store,
    workspace.id,
    "operator",
    "episode.uploaded",
    "episode",
    ep.id,
    `Uploaded “${title}” (${file.name}, ${Math.round(file.size / 1024)} KB, ${probe.durationSec ?? "?"}s${probe.width ? `, ${probe.width}×${probe.height}` : ""}) — rights: ${rights.basis}.`,
  );
  saveStore();

  return NextResponse.json({ episode: ep }, { status: 201 });
}
