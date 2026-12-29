/**
 * ASR adapter (Slice 2) — provider seam per the master prompt §6.
 *
 * Active provider: local Whisper (faster-whisper, CPU int8) via a Python
 * subprocess — $0 marginal cost, works on this host today. Default model
 * is `base` (Slice 2.5 directive; override with ASR_MODEL). The model is
 * transcript-only by design: it never fabricates text beyond the audio,
 * and low-confidence segments are surfaced in the editor.
 *
 * Swap path: Amazon Transcribe (compare on cost/quality later) implements
 * the same job contract — job row in, segments + words out. Diarization
 * (speaker labels beyond the editable default) is a separate adapter
 * (e.g. pyannote) to be added with its own consent/token handling; until
 * then every segment starts as "Speaker 1" and the operator relabels in
 * the transcript editor, where corrections persist to the ledger.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  episodeUploadDir,
  getStore,
  logAudit,
  newId,
  nowIso,
  saveStore,
} from "./store";
import { extractAudio16k } from "./media";
import type { JobRecord, WordTiming } from "./ledger-types";

const execFileP = promisify(execFile);

interface RawSegment {
  start: number;
  end: number;
  text: string;
  confidence: number | null;
  words?: WordTiming[];
}

export function asrModel(): string {
  return process.env.ASR_MODEL ?? "base";
}

function asrPython(): string {
  if (process.env.ASR_PYTHON) return process.env.ASR_PYTHON;
  const venvPy = path.join(process.cwd(), "..", "asr-runtime", ".venv", "bin", "python");
  return fs.existsSync(venvPy) ? venvPy : "python3";
}

function hfHome(): string {
  return (
    process.env.HF_HOME ??
    path.join(process.cwd(), "..", "asr-runtime", "models")
  );
}

/** Run one transcribe job to completion (called fire-and-forget from the route). */
export async function runTranscriptionJob(jobId: string): Promise<void> {
  const store = getStore();
  const job: JobRecord | undefined = store.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const touch = (message: string) => {
    job.message = message;
    job.updatedAt = nowIso();
    saveStore();
  };

  try {
    const episode = store.episodes.find((e) => e.id === job.episodeId);
    if (!episode) throw new Error("Episode not found.");
    if (!episode.rights) {
      throw new Error(
        "Rights not recorded for this episode. Rule 1 (rights first): attach a rights basis + proof before processing.",
      );
    }
    const dir = episodeUploadDir(episode.id);
    const sourcePath = episode.storedFileName ? path.join(dir, episode.storedFileName) : "";
    if (!episode.storedFileName || !fs.existsSync(sourcePath)) {
      throw new Error(
        "No uploaded source file for this episode. URL ingests carry metadata only (no ripping) — upload the recording file to transcribe it.",
      );
    }

    job.status = "running";
    touch("Extracting 16 kHz mono audio with FFmpeg…");
    const wav = path.join(dir, "audio-16k.wav");
    await extractAudio16k(sourcePath, wav);

    const model = asrModel();
    touch(`Transcribing locally with Whisper (${model}, CPU)…`);
    const script = path.join(process.cwd(), "lib", "asr_whisper.py");
    const { stdout } = await execFileP(asrPython(), [script, wav, model], {
      timeout: 60 * 60_000,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, HF_HOME: hfHome() },
    });
    const lastLine = stdout.trim().split("\n").filter(Boolean).pop() ?? "{}";
    const parsed = JSON.parse(lastLine) as { language?: string; segments?: RawSegment[] };
    const rawSegments = parsed.segments ?? [];
    if (rawSegments.length === 0) throw new Error("Whisper returned no segments (silent file?).");

    const at = nowIso();
    store.transcriptSegments = store.transcriptSegments.filter((s) => s.videoId !== episode.id);
    for (const seg of rawSegments) {
      store.transcriptSegments.push({
        id: newId("seg"),
        videoId: episode.id,
        startSec: seg.start,
        endSec: seg.end,
        speaker: "Speaker 1",
        text: seg.text,
        confidence: seg.confidence,
        words: seg.words && seg.words.length ? seg.words : undefined,
        createdAt: at,
      });
    }
    episode.status = "ready";
    episode.transcriptSource = "asr";
    if (!episode.language && parsed.language) episode.language = parsed.language;

    job.status = "done";
    job.finishedAt = at;
    logAudit(
      store,
      episode.workspaceId,
      "system",
      "transcript.created",
      "episode",
      episode.id,
      `Whisper (${model}) transcribed “${episode.title}” — ${rawSegments.length} segments with word timings. Speakers default to “Speaker 1” pending diarization.`,
    );
    touch(`Done — ${rawSegments.length} segments with word timings.`);
  } catch (e) {
    job.status = "failed";
    job.finishedAt = nowIso();
    const message = e instanceof Error ? e.message : "Transcription failed.";
    logAudit(store, job.workspaceId, "system", "transcript.failed", "episode", job.episodeId, message);
    touch(message.slice(0, 400));
  }
}
