/**
 * Transcript intake parser — Slice 1 accepts pasted/uploaded SRT, VTT or
 * plain text so the editing surface exists before the ASR engine lands
 * (next slice swaps in Whisper-class ASR + diarization, F3.1/F3.2).
 * Output shape matches TranscriptSegment rows minus ids.
 */

export interface ParsedSegment {
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  confidence: number | null;
}

function parseTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (!m) return null;
  const [, h, min, sec, ms] = m;
  const total =
    (h ? parseInt(h, 10) * 3600 : 0) +
    parseInt(min, 10) * 60 +
    parseInt(sec, 10) +
    (ms ? parseInt(ms.padEnd(3, "0"), 10) / 1000 : 0);
  return Number.isFinite(total) ? total : null;
}

const SPEAKER_RE = /^([A-Z][A-Za-z0-9'’ .-]{0,24}):\s+(.+)$/;

function splitSpeaker(text: string, fallback: string): { speaker: string; text: string } {
  const m = text.match(SPEAKER_RE);
  if (m && !/^\d/.test(m[1])) return { speaker: m[1].trim(), text: m[2].trim() };
  return { speaker: fallback, text };
}

/** Parse SRT or VTT cue blocks. Returns [] when no timed cues are found. */
export function parseTimedTranscript(raw: string, fallbackSpeaker = "Speaker 1"): ParsedSegment[] {
  const cleaned = raw.replace(/^WEBVTT.*$/m, "").replace(/\r\n/g, "\n");
  const blocks = cleaned.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const out: ParsedSegment[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const tsLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (tsLineIdx === -1) continue;
    const [a, b] = lines[tsLineIdx].split("-->").map((s) => s.trim());
    const startSec = parseTimestamp(a.split(" ")[0]);
    const endSec = parseTimestamp((b ?? "").split(" ")[0]);
    if (startSec === null || endSec === null) continue;
    const text = lines.slice(tsLineIdx + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!text) continue;
    const { speaker, text: spoken } = splitSpeaker(text, fallbackSpeaker);
    out.push({ startSec, endSec, speaker, text: spoken, confidence: null });
  }
  out.sort((x, y) => x.startSec - y.startSec);
  return out;
}

/** Plain-text fallback: one segment per non-empty line, estimated 6s spacing. */
export function parsePlainTranscript(raw: string, fallbackSpeaker = "Speaker 1"): ParsedSegment[] {
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.map((line, i) => {
    const { speaker, text } = splitSpeaker(line, fallbackSpeaker);
    return { startSec: i * 6, endSec: i * 6 + 6, speaker, text, confidence: null };
  });
}

export function parseTranscript(raw: string): ParsedSegment[] {
  const timed = parseTimedTranscript(raw);
  if (timed.length > 0) return timed;
  return parsePlainTranscript(raw);
}

export function detectTranscriptKind(raw: string): "srt" | "vtt" | "txt" {
  if (/^WEBVTT/m.test(raw)) return "vtt";
  if (/-->\s*\d/.test(raw)) return "srt";
  return "txt";
}

/** "12:04" | "1:02:03" | "724" → seconds. Null when unparsable. */
export function parseTimeToSec(raw: string): number | null {
  const t = raw.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t));
  const parts = t.split(":").map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function secToClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
