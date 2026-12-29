/**
 * Clip export renderer (basic Slice 3) — FFmpeg, local, $0 marginal cost.
 * 9:16 (1080×1920), burned ASS captions in the Shorts safe zone, loudnorm
 * to −14 LUFS, plus an SRT sidecar. Framing per format profile:
 * talking-head/two-person → aspect-fill crop; screen → blurred backdrop
 * with the full frame letterboxed (UI stays legible); audio-only sources
 * render over a branded slate so the timing/captions are still provable.
 * Rights gate: rendering refuses episodes without rights on file.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  episodeUploadDir,
  getStore,
  logAudit,
  nowIso,
  saveStore,
} from "./store";
import { ffmpegPath, probeMedia } from "./media";
import type { ClipRecord, JobRecord, SourceVideo, TranscriptSegment } from "./ledger-types";

const execFileP = promisify(execFile);

export function exportsRoot(): string {
  return path.join(process.cwd(), "data", "exports");
}

export function exportDirFor(clipId: string): string {
  const dir = path.join(exportsRoot(), clipId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

interface Cue {
  start: number; // seconds, clip-relative
  end: number;
  text: string;
}

function wrapCaption(text: string, maxChars = 38): string {
  const words = text.replace(/\{[^}]*\}/g, "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && line.length + 1 + w.length > maxChars) {
      lines.push(line);
      line = w;
    } else {
      line = line ? `${line} ${w}` : w;
    }
    if (lines.length === 2) {
      // fold the rest into the second line (captions stay readable, not verbatim-perfect)
      const rest = words.slice(words.indexOf(w) + 1).join(" ");
      lines[1] = `${line} ${rest}`.trim();
      line = "";
      break;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2).join("\n");
}

function buildCues(segments: TranscriptSegment[], clip: ClipRecord): Cue[] {
  const cues: Cue[] = [];
  for (const seg of segments) {
    const start = Math.max(seg.startSec, clip.startSec);
    const end = Math.min(seg.endSec, clip.endSec);
    if (end <= start) continue;
    cues.push({ start: start - clip.startSec, end: end - clip.startSec, text: seg.text.trim() });
  }
  return cues;
}

function assTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const whole = Math.floor(s);
  const cs = Math.round((s - whole) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function srtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const whole = Math.floor(s);
  const ms = Math.round((s - whole) * 1000);
  return `${h}:${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function buildAss(cues: Cue[]): string {
  const header = `[Script Info]
Title: Hukora captions
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hukora,DejaVu Sans,62,&H00F4EFE6,&H00F4EFE6,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,2,2,48,48,360,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const body = cues
    .map((c) => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Hukora,,0,0,0,,${wrapCaption(c.text).replace(/\n/g, "\\N")}`)
    .join("\n");
  return header + body + "\n";
}

function buildSrt(cues: Cue[]): string {
  return cues
    .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${wrapCaption(c.text)}\n`)
    .join("\n");
}


function venvPython(): string {
  if (process.env.ASR_PYTHON) return process.env.ASR_PYTHON;
  const py = path.join(process.cwd(), "..", "asr-runtime", ".venv", "bin", "python");
  return fs.existsSync(py) ? py : "python3";
}

/** Median face center (frame fractions) across the clip, or null → center crop. */
async function faceCropCenter(
  sourcePath: string,
  startSec: number,
  endSec: number,
  workDir: string,
): Promise<{ x: number; y: number } | null> {
  const framesDir = path.join(workDir, ".frames");
  try {
    fs.mkdirSync(framesDir, { recursive: true });
    const dur = Math.max(1, endSec - startSec);
    await execFileP(
      ffmpegPath(),
      ["-y", "-ss", String(startSec), "-i", sourcePath, "-t", String(dur),
       "-vf", "fps=1,scale=320:-2", "-q:v", "4", path.join(framesDir, "f%03d.jpg")],
      { timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024 },
    );
    const script = path.join(process.cwd(), "lib", "face_crop.py");
    const { stdout } = await execFileP(venvPython(), [script, framesDir], {
      timeout: 10 * 60_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const last = String(stdout).trim().split("\n").pop() ?? "null";
    const parsed = JSON.parse(last) as { x?: number; y?: number } | null;
    return parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)
      ? { x: parsed.x as number, y: parsed.y as number }
      : null;
  } catch {
    return null;
  } finally {
    try { fs.rmSync(framesDir, { recursive: true, force: true }); } catch { /* best-effort */ }
  }
}

async function extractPoster(inputPath: string, atSec: number, outPath: string): Promise<void> {
  await execFileP(
    ffmpegPath(),
    ["-y", "-ss", String(atSec), "-i", inputPath, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "3", outPath],
    { timeout: 5 * 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
}

/** Poster frame straight from the source (used at suggestion time so every
 *  clip card has a thumbnail before export). Best-effort; returns success. */
export async function generateSourcePoster(episode: SourceVideo, clip: ClipRecord): Promise<boolean> {
  try {
    const sourcePath = path.join(episodeUploadDir(episode.id), episode.storedFileName ?? "");
    const dir = exportDirFor(clip.id);
    const mid = (clip.startSec + clip.endSec) / 2;
    await extractPoster(sourcePath, mid, path.join(dir, "poster.jpg"));
    return true;
  } catch {
    return false;
  }
}

async function renderClipFile(
  episode: SourceVideo,
  clip: ClipRecord,
  dir: string,
  hasCaptions: boolean,
  useVoiceover = false,
): Promise<string> {
  const sourcePath = path.join(episodeUploadDir(episode.id), episode.storedFileName ?? "");
  const probe = await probeMedia(sourcePath);
  const outName = "clip-9x16.mp4";
  const outPath = path.join(dir, outName);
  const sub = hasCaptions ? `,subtitles=captions.ass` : "";
  const S = clip.startSec;
  const E = clip.endSec;
  const voPath = useVoiceover ? path.join(dir, "voiceover.wav") : null;
  const hasVo = !!voPath && fs.existsSync(voPath);

  const args: string[] = ["-y", "-i", sourcePath];
  if (hasVo) args.push("-i", voPath as string);
  const slateIndex = hasVo ? 2 : 1;
  const aIn = hasVo ? "1:a" : "0:a";
  const aStart = hasVo ? 0 : S;
  const aEnd = hasVo ? clip.durationSec : E;
  const aChain = `[${aIn}]atrim=start=${aStart}:end=${aEnd},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1,aresample=48000[aout]`;
  const landscape = (probe.width ?? 0) >= (probe.height ?? 0);
  let vChain: string;
  if (probe.hasVideo && episode.formatProfile === "screen") {
    vChain = `[0:v]trim=start=${S}:end=${E},setpts=PTS-STARTPTS,fps=30,split=2[bg][fg];[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=luma_radius=20:luma_power=1[bg2];[fg]scale=1080:-2[fg2];[bg2][fg2]overlay=(W-w)/2:(H-h)/2${sub}[vout]`;
  } else if (probe.hasVideo && episode.formatProfile === "two-person" && landscape) {
    // Side-by-side speakers → stacked vertical split, each full-width.
    vChain = `[0:v]trim=start=${S}:end=${E},setpts=PTS-STARTPTS,fps=30,split=2[top][bot];[top]crop=iw/2:ih:0:0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:960[tp];[bot]crop=iw/2:ih:iw/2:0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:960[bt];[tp][bt]vstack=inputs=2${sub}[vout]`;
  } else if (probe.hasVideo && episode.formatProfile === "talking-head" && landscape && probe.width && probe.height) {
    // Face-aware crop: the 9:16 window follows the median detected face.
    const cropW = Math.max(2, Math.floor((probe.height * 9) / 16));
    let x = Math.floor((probe.width - cropW) / 2);
    const center = await faceCropCenter(sourcePath, S, E, dir);
    if (center) {
      const faceX = Math.floor(center.x * probe.width);
      x = Math.min(Math.max(0, faceX - Math.floor(cropW / 2)), probe.width - cropW);
    }
    vChain = `[0:v]trim=start=${S}:end=${E},setpts=PTS-STARTPTS,fps=30,crop=${cropW}:${probe.height}:${x}:0,scale=1080:1920${sub}[vout]`;
  } else if (probe.hasVideo) {
    vChain = `[0:v]trim=start=${S}:end=${E},setpts=PTS-STARTPTS,fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920${sub}[vout]`;
  } else {
    args.push("-f", "lavfi", "-i", `color=c=0x141311:s=1080x1920:r=30:d=${clip.durationSec}`);
    vChain = `[${slateIndex}:v]setpts=PTS-STARTPTS${sub}[vout]`;
  }

  args.push(
    "-filter_complex", `${vChain};${aChain}`,
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-ac", "2",
    "-movflags", "+faststart",
    outName,
  );

  await execFileP(ffmpegPath(), args, {
    cwd: dir,
    timeout: 30 * 60_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return outName;
}

/** Run one export job (called fire-and-forget from the route). */
export async function runExportJob(jobId: string): Promise<void> {
  const store = getStore();
  const job: JobRecord | undefined = store.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const clipId = job.clipId ?? job.episodeId;
  const clip = store.clips.find((c) => c.id === clipId);
  const touch = (message: string) => {
    job.message = message;
    job.updatedAt = nowIso();
    saveStore();
  };

  try {
    if (!clip) throw new Error("Clip not found for this export job.");
    const episode = store.episodes.find((e) => e.id === clip.videoId);
    if (!episode) throw new Error("Episode not found.");
    if (!episode.rights) throw new Error("Rights not recorded for this episode — Rule 1 blocks rendering.");
    if (!episode.storedFileName) throw new Error("No source file attached to this episode yet.");

    job.status = "running";
    clip.exportStatus = "rendering";
    touch(`Rendering “${clip.title}” to 9:16 (FFmpeg, captions burned, −14 LUFS)…`);
    saveStore();

    const dir = exportDirFor(clip.id);
    const segments = store.transcriptSegments
      .filter((s) => s.videoId === episode.id)
      .sort((a, b) => a.startSec - b.startSec);
    const cues = buildCues(segments, clip);
    const hasCaptions = cues.length > 0;
    if (hasCaptions) {
      fs.writeFileSync(path.join(dir, "captions.ass"), buildAss(cues), "utf8");
      fs.writeFileSync(path.join(dir, "captions.srt"), buildSrt(cues), "utf8");
      clip.srtFile = "captions.srt";
    }

    const outName = await renderClipFile(episode, clip, dir, hasCaptions, job.voiceover === true && !!clip.voiceoverFile);
    try {
      const posterAt = Math.min(5, Math.max(0.5, clip.durationSec / 2));
      await extractPoster(path.join(dir, outName), posterAt, path.join(dir, "poster.jpg"));
      clip.posterFile = "poster.jpg";
    } catch { /* poster is best-effort */ }
    const chosenHook = store.hooks.find((h) => h.clipId === clip.id && h.chosen)?.text;
    const pack = {
      clipId: clip.id,
      title: clip.title,
      selectedHook: clip.selectedHook ?? chosenHook ?? clip.title,
      hookVariants: clip.hookVariants ?? [],
      windowSec: { start: clip.startSec, end: clip.endSec, duration: clip.durationSec },
      framingMode: clip.framingMode,
      prediction: {
        score: clip.predictedScore,
        predictedRetentionPct: clip.predictedRetentionPct,
        reasons: clip.scoreReasons,
      },
      originalValue: {
        status: clip.originalValueStatus ?? null,
        reasons: clip.originalValueReasons ?? [],
      },
      similarityWarning: clip.similarityWarning ?? null,
      files: { video: outName, srt: clip.srtFile ?? null, poster: clip.posterFile ?? null },
      exportedAt: nowIso(),
    };
    fs.writeFileSync(path.join(dir, "pack.json"), JSON.stringify(pack, null, 2), "utf8");
    clip.packFile = "pack.json";
    clip.exportFile = outName;
    clip.exportStatus = "ready";
    job.status = "done";
    job.finishedAt = nowIso();
    const sizeKb = Math.round(fs.statSync(path.join(dir, outName)).size / 1024);
    logAudit(
      store,
      clip.workspaceId,
      "operator",
      "clip.exported",
      "clip",
      clip.id,
      `Exported “${clip.title}” — 9:16 MP4 (${sizeKb} KB)${hasCaptions ? " with burned captions + SRT" : " (no captions: no transcript overlap)"}, loudnorm −14 LUFS.`,
    );
    touch(`Export ready — ${outName} (${sizeKb} KB)${hasCaptions ? " with captions + SRT" : ""}${job.voiceover && clip.voiceoverFile ? " with AI voiceover" : ""}.`);
  } catch (e) {
    job.status = "failed";
    job.finishedAt = nowIso();
    if (clip) clip.exportStatus = "failed";
    const message = e instanceof Error ? e.message : "Export failed.";
    logAudit(store, job.workspaceId, "system", "clip.export_failed", "clip", clipId, message);
    touch(message.slice(0, 400));
  }
}
