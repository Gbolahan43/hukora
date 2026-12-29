/**
 * Black Forest Labs FLUX adapter (Slice 5, Video Studio).
 *
 * Verified against official BFL docs (2026-12-28): FLUX1.1 [pro]
 * POST https://api.bfl.ai/v1/flux-pro-1.1 with header `x-key: <BFL_API_KEY>`
 * and {prompt,width,height} returns {id,polling_url}; poll polling_url
 * (same header) until status Ready/Error/Failed; result.sample is a
 * signed URL valid ~10 minutes — download immediately. $0.04/image.
 * Without BFL_API_KEY the adapter throws `flux_not_configured` (501)
 * so the UI can explain setup instead of failing mysteriously.
 */
import fs from "node:fs";
import { streamToFile } from "./importers";

export class FluxError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "FluxError";
  }
}

export function fluxConfigured(): boolean {
  return !!process.env.BFL_API_KEY;
}

export const FLUX_COST_PER_IMAGE_USD = 0.04;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fluxGenerateStill(prompt: string, outPath: string): Promise<void> {
  const key = process.env.BFL_API_KEY;
  if (!key) {
    throw new FluxError(
      "flux_not_configured",
      "AI image generation isn't configured on this server yet. Set BFL_API_KEY (Black Forest Labs — FLUX1.1 [pro], ~$0.04/image) in .env.local. The local draft renderer works without a key.",
      501,
    );
  }
  const headers = { "x-key": key, accept: "application/json", "Content-Type": "application/json" };

  const submit = await fetch("https://api.bfl.ai/v1/flux-pro-1.1", {
    method: "POST",
    headers,
    body: JSON.stringify({
      prompt: prompt.slice(0, 2000),
      width: 704, // multiples of 32; ≈9:16
      height: 1248,
      output_format: "jpeg",
    }),
  });
  if (!submit.ok) {
    const body = await submit.text().catch(() => "");
    throw new FluxError("flux_submit_failed", `FLUX submit failed (HTTP ${submit.status}): ${body.slice(0, 200)}`, 502);
  }
  const submitted = (await submit.json()) as { id?: string; polling_url?: string };
  if (!submitted.polling_url) {
    throw new FluxError("flux_no_polling_url", "FLUX submit returned no polling_url.", 502);
  }

  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    await sleep(2000);
    const res = await fetch(submitted.polling_url, { headers });
    if (!res.ok) continue;
    const result = (await res.json()) as { status?: string; result?: { sample?: string } };
    if (result.status === "Ready") {
      const sample = result.result?.sample;
      if (!sample) throw new FluxError("flux_no_sample", "FLUX ready but result.sample missing.", 502);
      const img = await fetch(sample);
      if (!img.ok || !img.body) throw new FluxError("flux_download_failed", `Still download failed (HTTP ${img.status}).`, 502);
      await streamToFile(img, outPath, 25 * 1024 * 1024, "FLUX still download failed");
      if (!fs.existsSync(outPath)) throw new FluxError("flux_download_failed", "Still download wrote no file.", 502);
      return;
    }
    if (result.status === "Error" || result.status === "Failed") {
      throw new FluxError("flux_generation_failed", `FLUX generation ${String(result.status).toLowerCase()}: ${JSON.stringify(result).slice(0, 200)}`, 502);
    }
  }
  throw new FluxError("flux_timeout", "FLUX generation timed out after 5 minutes.", 504);
}
