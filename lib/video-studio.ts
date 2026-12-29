/**
 * Video Studio (Slice 5) — scenes from a Script Studio script, rendered
 * stills-first (Master Prompt: stills before video spend).
 *
 * Two render modes behind one job type (`video` + `studioMode`):
 *  - "draft": local FFmpeg title-card frames ($0, works today) — clearly
 *    a storyboard draft, NOT AI video.
 *  - "flux": one FLUX1.1 [pro] still per scene via lib/flux.ts
 *    (~$0.04/image, gated on BFL_API_KEY), then the same stitch.
 * Stitch = slideshow MP4 (1080×1920) at each scene's estimated duration,
 * with the clip's Piper voiceover when one exists (else silence).
 * Character consistency: the operator-locked `characterPrompt` on the
 * clip is woven into every visual prompt.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getStore, logAudit, nowIso, saveStore } from "./store";
import { exportDirFor } from "./render";
import { ffmpegPath } from "./media";
import { fluxGenerateStill, FLUX_COST_PER_IMAGE_USD } from "./flux";
import type { ClipRecord, ScriptRecord, StudioScene } from "./ledger-types";

const execFileP = promisify(execFile);

const FONT_PATH =
  process.env.HUKORA_FONT ?? "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const DRAFT_BG = ["0x141311", "0x1d1712", "0x12181f", "0x1a1410", "0x17131d"];

function estimateDurationSec(line: string): number {
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(12, Math.max(2, Math.round((words / 2.5) * 10) / 10));
}

export function planScenes(script: ScriptRecord, characterPrompt?: string): StudioScene[] {
  const character =
    characterPrompt?.trim() ||
    "a consistent presenter character, same face, outfit and style in every frame";
  const scenes: StudioScene[] = [];
  const push = (kind: StudioScene["kind"], line: string) => {
    const text = line.trim();
    if (!text) return;
    const lead =
      kind === "hook"
        ? `Scroll-stopping vertical opening still about: ${text}`
        : kind === "cta"
          ? `Closing vertical still, subject addressing camera: ${text}`
          : `Vertical still illustrating: ${text}`;
    scenes.push({
      index: scenes.length + 1,
      kind,
      line: text,
      visualPrompt: `${lead}. Featuring ${character}. Photorealistic, cinematic light, 9:16 vertical composition, no text overlays.`,
      durationSec: estimateDurationSec(text),
    });
  };
  push("hook", script.hook);
  for (const p of script.points) push("point", p);
  push("cta", script.cta);
  return scenes;
}

async function renderDraftFrame(scene: StudioScene, outPath: string, dir: string): Promise<void> {
  const txtPath = path.join(dir, `.scene-${scene.index}.txt`);
  const words = scene.line.slice(0, 140).split(/\s+/).filter(Boolean);
  const wrapped: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > 24) { wrapped.push(cur); cur = w; }
    else cur = cur ? `${cur} ${w}` : w;
    if (wrapped.length === 5) break;
  }
  if (cur && wrapped.length < 6) wrapped.push(cur);
  fs.writeFileSync(txtPath, wrapped.join("\n"), "utf8");
  const bg = DRAFT_BG[(scene.index - 1) % DRAFT_BG.length];
  const vf =
    `drawtext=textfile=${txtPath}:fontfile=${FONT_PATH}:fontsize=48:fontcolor=0xF4EFE6:` +
    `borderw=3:bordercolor=black:x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=black@0.45:boxborderw=24`;
  try {
    await execFileP(
      ffmpegPath(),
      ["-y", "-f", "lavfi", "-i", `color=c=${bg}:s=1080x1920:r=30:d=1`, "-vf", vf, "-frames:v", "1", outPath],
      { timeout: 5 * 60_000, maxBuffer: 16 * 1024 * 1024 },
    );
  } finally {
    try { fs.rmSync(txtPath, { force: true }); } catch { /* best-effort */ }
  }
}

async function stitchSlideshow(
  imagePaths: string[],
  durationsSec: number[],
  audioPath: string | null,
  outPath: string,
  dir: string,
): Promise<void> {
  const listPath = path.join(dir, ".slideshow.txt");
  const total = durationsSec.reduce((a, b) => a + b, 0);
  const lines: string[] = [];
  imagePaths.forEach((p, i) => {
    lines.push(`file '${p.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${durationsSec[i]}`);
  });
  lines.push(`file '${imagePaths[imagePaths.length - 1].replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(listPath, lines.join("\n") + "\n", "utf8");

  const args = ["-y", "-f", "concat", "-safe", "0", "-i", listPath];
  if (audioPath && fs.existsSync(audioPath)) args.push("-i", audioPath);
  else args.push("-f", "lavfi", "-i", "anullsrc=cl=stereo:r=48000");
  args.push(
    "-filter_complex",
    `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vout];` +
      `[1:a]apad,atrim=0:${total.toFixed(2)},loudnorm=I=-14:TP=-1,aresample=48000[aout]`,
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-c:a", "aac", "-b:a", "160k", "-ac", "2",
    "-movflags", "+faststart",
    outPath,
  );
  try {
    await execFileP(ffmpegPath(), args, { timeout: 30 * 60_000, maxBuffer: 16 * 1024 * 1024 });
  } finally {
    try { fs.rmSync(listPath, { force: true }); } catch { /* best-effort */ }
  }
}

/** Run one Video Studio job (draft frames locally, or FLUX stills). */
export async function runStudioJob(jobId: string): Promise<void> {
  const store = getStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const clipId = job.clipId ?? job.episodeId;
  const clip: ClipRecord | undefined = store.clips.find((c) => c.id === clipId);
  const touch = (message: string) => {
    job.message = message;
    job.updatedAt = nowIso();
    saveStore();
  };
  const mode = job.studioMode ?? "draft";

  try {
    if (!clip) throw new Error("Clip not found for this Video Studio job.");
    const script = store.scripts.find((s) => s.clipId === clip.id);
    if (!script) throw new Error("No script for this clip yet — draft one in Script Studio first.");
    const scenes = planScenes(script, clip.characterPrompt);
    if (!scenes.length) throw new Error("Script produced no scenes — add hook/points/cta text first.");

    job.status = "running";
    clip.exportStatus = clip.exportStatus ?? "none";
    touch(
      mode === "flux"
        ? `Generating ${scenes.length} AI stills with FLUX (~$${(scenes.length * FLUX_COST_PER_IMAGE_USD).toFixed(2)})…`
        : `Rendering ${scenes.length} local draft frames…`,
    );
    saveStore();

    const dir = exportDirFor(clip.id);
    const imagePaths: string[] = [];
    if (mode === "flux") {
      for (const scene of scenes) {
        const out = path.join(dir, `scene-${String(scene.index).padStart(2, "0")}.jpg`);
        touch(`FLUX still ${scene.index}/${scenes.length}…`);
        await fluxGenerateStill(scene.visualPrompt, out);
        imagePaths.push(out);
      }
    } else {
      for (const scene of scenes) {
        const out = path.join(dir, `scene-${String(scene.index).padStart(2, "0")}.png`);
        await renderDraftFrame(scene, out, dir);
        imagePaths.push(out);
      }
    }

    const audioPath = clip.voiceoverFile ? path.join(dir, clip.voiceoverFile) : null;
    const outName = mode === "flux" ? "studio-flux.mp4" : "studio-draft.mp4";
    touch(`Stitching ${scenes.length} scenes → ${outName}…`);
    await stitchSlideshow(imagePaths, scenes.map((s) => s.durationSec), audioPath, path.join(dir, outName), dir);

    clip.studioFile = outName;
    job.status = "done";
    job.finishedAt = nowIso();
    const sizeKb = Math.round(fs.statSync(path.join(dir, outName)).size / 1024);
    logAudit(
      store,
      clip.workspaceId,
      "operator",
      mode === "flux" ? "studio.flux_rendered" : "studio.draft_rendered",
      "clip",
      clip.id,
      mode === "flux"
        ? `Video Studio generated ${scenes.length} FLUX stills (~$${(scenes.length * FLUX_COST_PER_IMAGE_USD).toFixed(2)} at $${FLUX_COST_PER_IMAGE_USD}/image) and stitched ${outName} (${sizeKb} KB) for “${clip.title}”.`
        : `Video Studio rendered local draft storyboard ${outName} (${sizeKb} KB, ${scenes.length} scenes) for “${clip.title}” — placeholder frames, not AI video.`,
    );
    touch(
      mode === "flux"
        ? `Studio video ready — ${outName} (${sizeKb} KB, ${scenes.length} AI stills).`
        : `Draft ready — ${outName} (${sizeKb} KB, ${scenes.length} local frames). Add BFL_API_KEY for AI stills.`,
    );
  } catch (e) {
    job.status = "failed";
    job.finishedAt = nowIso();
    const message = e instanceof Error ? e.message : "Video Studio job failed.";
    logAudit(store, job.workspaceId, "system", "studio.failed", "clip", clipId, message);
    touch(message.slice(0, 400));
  }
}
