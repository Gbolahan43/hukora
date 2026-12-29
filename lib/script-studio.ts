/**
 * Script Studio (Slice 4) — the original-value layer (Rule 3).
 *
 * Drafts an operator-editable script for a clip from its own transcript
 * window (hook = chosen HookVariant, points = strongest claim sentences,
 * CTA), then optionally synthesizes it to a Piper voiceover (`data/exports/
 * <clipId>/voiceover.wav`) that the exporter can mux in place of the
 * source audio. Drafts are deterministic templates over the speaker's
 * words — the operator rewrites/approves before anything is posted
 * (Rule 5). Synthetic voice ⇒ `disclosureRequired` (Master Prompt rule 7).
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { getStore, logAudit, nowIso, saveStore } from "./store";
import { exportDirFor } from "./render";
import type { ClipRecord, ScriptRecord, TranscriptSegment } from "./ledger-types";


export function composeScriptText(hook: string, points: string[], cta: string): string {
  return [hook, ...points, cta].map((s) => s.trim()).filter(Boolean).join("\n\n");
}

export function scriptToSpeech(script: Pick<ScriptRecord, "hook" | "points" | "cta">): string {
  return [script.hook, ...script.points, script.cta].join(" ").replace(/\s+/g, " ").trim();
}

/** Fold free-text edits back into hook/points/cta (paragraph structure). */
export function applyTextToScript(script: ScriptRecord, fullText: string): void {
  const paras = fullText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  script.fullText = fullText;
  if (!paras.length) return;
  script.hook = paras[0];
  if (paras.length > 2) {
    script.points = paras.slice(1, -1);
    script.cta = paras[paras.length - 1];
  } else if (paras.length === 2) {
    script.points = [paras[1]];
    script.cta = "";
  } else {
    script.points = [];
    script.cta = "";
  }
}

function sentenceScore(s: string): number {
  let sc = 0;
  if (/\d/.test(s)) sc += 2;
  if (/\b(because|means|why|so that)\b/i.test(s)) sc += 1;
  if (/\b(mistake|secret|never|nobody|truth)\b/i.test(s)) sc += 1;
  return sc;
}

/** Deterministic first draft from the clip's transcript window. */
export function draftScript(
  clip: ClipRecord,
  windowSegments: TranscriptSegment[],
): Omit<ScriptRecord, "id" | "createdAt" | "updatedAt"> {
  const text = windowSegments.map((s) => s.text).join(" ");
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
  const ranked = sentences
    .map((s, i) => ({ s, i, sc: sentenceScore(s) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 4)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
  const points = (ranked.length ? ranked : sentences.slice(1, 5)).slice(0, 4);
  const hook = clip.selectedHook ?? sentences[0] ?? clip.title;
  const cta = "Follow for more breakdowns like this.";
  return {
    clipId: clip.id,
    workspaceId: clip.workspaceId,
    title: clip.title,
    hook,
    points,
    cta,
    fullText: composeScriptText(hook, points, cta),
    status: "draft",
    disclosureRequired: false,
  };
}

function piperVoicePath(): string {
  return (
    process.env.PIPER_VOICE ??
    path.join(process.cwd(), "..", "asr-runtime", "piper", "voice.onnx")
  );
}

function runPiper(py: string, voice: string, outPath: string, text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(py, ["-m", "piper", "-m", voice, "-f", outPath]);
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("piper timed out after 15 min"));
    }, 15 * 60_000);
    child.stderr?.on("data", (d) => { stderr += String(d).slice(0, 500); });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`piper exited ${code}: ${stderr.slice(0, 200)}`));
    });
    child.stdin?.write(text);
    child.stdin?.end();
  });
}

/** Synthesize speech with Piper. Tries `python3 -m piper`, then the venv. */
export async function synthesizeVoiceover(text: string, outPath: string): Promise<void> {
  const voice = piperVoicePath();
  if (!fs.existsSync(voice)) {
    throw new Error(`Piper voice not found at ${voice} — set PIPER_VOICE to a voice .onnx file.`);
  }
  const candidates = ["python3"];
  const venvPy = path.join(process.cwd(), "..", "asr-runtime", ".venv", "bin", "python");
  if (fs.existsSync(venvPy)) candidates.push(venvPy);
  const attempts: string[] = [];
  for (const py of candidates) {
    try {
      await runPiper(py, voice, outPath, text);
      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) return;
      attempts.push(`${py}: no output file`);
    } catch (e) {
      attempts.push(`${py}: ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    }
  }
  throw new Error(`Voiceover synthesis failed (${attempts.join(" | ")}). Is piper-tts installed for python3?`);
}

/** Run one voiceover job (called fire-and-forget from the route). */
export async function runVoiceoverJob(jobId: string): Promise<void> {
  const store = getStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const clipId = job.clipId ?? job.episodeId;
  const clip = store.clips.find((c) => c.id === clipId);
  const touch = (message: string) => {
    job.message = message;
    job.updatedAt = nowIso();
    saveStore();
  };

  try {
    if (!clip) throw new Error("Clip not found for this voiceover job.");
    const script =
      store.scripts.find((s) => s.clipId === clip.id) ??
      (clip.scriptId ? store.scripts.find((s) => s.id === clip.scriptId) : undefined);
    if (!script) throw new Error("No script for this clip yet — draft one in Script Studio first.");

    job.status = "running";
    touch(`Synthesizing voiceover with Piper (“${clip.title}”)…`);
    saveStore();

    const dir = exportDirFor(clip.id);
    const outPath = path.join(dir, "voiceover.wav");
    await synthesizeVoiceover(scriptToSpeech(script), outPath);

    clip.voiceoverFile = "voiceover.wav";
    clip.scriptId = script.id;
    if (clip.exportStatus === "ready") clip.exportStatus = "none";
    job.status = "done";
    job.finishedAt = nowIso();
    const sizeKb = Math.round(fs.statSync(outPath).size / 1024);
    logAudit(
      store,
      clip.workspaceId,
      "operator",
      "voiceover.synthesized",
      "clip",
      clip.id,
      `AI voiceover synthesized for “${clip.title}” (${sizeKb} KB) from script ${script.status === "approved" ? "(approved)" : "(still in draft)"}${script.disclosureRequired ? " — AI disclosure required when posting" : ""}.`,
    );
    touch(`Voiceover ready — voiceover.wav (${sizeKb} KB). Re-export with voiceover to use it.`);
  } catch (e) {
    job.status = "failed";
    job.finishedAt = nowIso();
    const message = e instanceof Error ? e.message : "Voiceover failed.";
    logAudit(store, job.workspaceId, "system", "voiceover.failed", "clip", clipId, message);
    touch(message.slice(0, 400));
  }
}
