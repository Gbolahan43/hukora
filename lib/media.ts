/**
 * Media helpers (server-only): FFmpeg resolution, probing, audio extraction.
 * The workspace ships a compressed static FFmpeg (bin/ffmpeg.xz, ~50 MB);
 * it is extracted to the OS temp dir on first use. Fallbacks: $FFMPEG_PATH,
 * an extracted bin/ffmpeg, then imageio-ffmpeg's binary via python3.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

let cachedFfmpeg: string | null = null;

export function ffmpegPath(): string {
  if (cachedFfmpeg) return cachedFfmpeg;
  if (process.env.FFMPEG_PATH) return (cachedFfmpeg = process.env.FFMPEG_PATH);

  const binDir = path.join(process.cwd(), "bin");
  const direct = path.join(binDir, "ffmpeg");
  if (fs.existsSync(direct)) return (cachedFfmpeg = direct);

  const xz = path.join(binDir, "ffmpeg.xz");
  if (fs.existsSync(xz)) {
    const out = path.join(os.tmpdir(), "hukora-ffmpeg-static");
    if (!fs.existsSync(out)) {
      execFileSync("sh", ["-c", `xz -dkc ${JSON.stringify(xz)} > ${JSON.stringify(out)}`], { timeout: 300_000 });
      fs.chmodSync(out, 0o755);
    }
    return (cachedFfmpeg = out);
  }

  const py = execFileSync(
    "python3",
    ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"],
    { encoding: "utf8", timeout: 30_000 },
  ).trim();
  return (cachedFfmpeg = py);
}

export interface MediaProbe {
  durationSec?: number;
  width?: number;
  height?: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

/** Probe via `ffmpeg -i` stderr (works with the static build; no ffprobe needed). */
export async function probeMedia(file: string): Promise<MediaProbe> {
  let stderr = "";
  try {
    await execFileP(ffmpegPath(), ["-i", file], { timeout: 60_000 });
  } catch (e) {
    stderr = (e as { stderr?: string }).stderr ?? "";
  }
  const durM = stderr.match(/Duration:\s*(\d+):(\d{2}):(\d{2})(?:\.(\d+))?/);
  const durationSec = durM
    ? Number(durM[1]) * 3600 + Number(durM[2]) * 60 + Number(durM[3]) + Number(`0.${durM[4] ?? 0}`)
    : undefined;
  const sizeM = stderr.match(/Video:.*?\b(\d{3,5})x(\d{3,5})\b/);
  return {
    durationSec: durationSec !== undefined ? Math.round(durationSec) : undefined,
    width: sizeM ? Number(sizeM[1]) : undefined,
    height: sizeM ? Number(sizeM[2]) : undefined,
    hasVideo: /Stream .*Video:/.test(stderr),
    hasAudio: /Stream .*Audio:/.test(stderr),
  };
}

/** Extract 16 kHz mono WAV — the ASR input format. */
export async function extractAudio16k(input: string, output: string): Promise<void> {
  await execFileP(
    ffmpegPath(),
    ["-y", "-i", input, "-vn", "-ac", "1", "-ar", "16000", output],
    { timeout: 30 * 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
}
