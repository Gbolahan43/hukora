/**
 * Caption Studio — pure typography + timing logic for burned captions.
 *
 * `render.ts` owns FFmpeg/IO; this module owns everything testable:
 * presets, validation, word-timed chunking, ASS (animated) and SRT output.
 * Word-pop events are emitted as one ASS line per active word so the
 * highlight colour visibly moves with the speaker. Transcripts without
 * word timings fall back to the old segment cadence (never invented timings).
 */
import type {
  CaptionAnimation,
  CaptionFontId,
  CaptionPosition,
  CaptionStyle,
  TranscriptSegment,
} from "./ledger-types";

export interface CaptionFont {
  id: CaptionFontId;
  label: string;
  /** Family name libass resolves inside the bundled fonts/ directory. */
  assFamily: string;
  /** CSS family for the live browser preview. */
  cssFamily: string;
  note: string;
}

export const CAPTION_FONTS: CaptionFont[] = [
  {
    id: "geist",
    label: "Geist",
    assFamily: "Geist",
    cssFamily: '"Geist", sans-serif',
    note: "Brand sans · clean, modern",
  },
  {
    id: "instrument-serif",
    label: "Instrument Serif",
    assFamily: "Instrument Serif",
    cssFamily: '"Instrument Serif", Georgia, serif',
    note: "Editorial serif · cinematic",
  },
  {
    id: "bebas-neue",
    label: "Bebas Neue",
    assFamily: "Bebas Neue",
    cssFamily: '"Bebas Neue", Impact, sans-serif',
    note: "Condensed caps · high impact",
  },
];

const FONT_IDS = CAPTION_FONTS.map((f) => f.id);
const ANIMATIONS: CaptionAnimation[] = ["word-pop", "fade", "none"];
const POSITIONS: CaptionPosition[] = ["lower", "center"];

export interface CaptionPreset {
  id: string;
  name: string;
  description: string;
  style: CaptionStyle;
}

export const CAPTION_PRESETS: CaptionPreset[] = [
  {
    id: "hukora-classic",
    name: "Hukora Classic",
    description: "Ivory Geist, Signal word-pop, lower third.",
    style: {
      preset: "hukora-classic",
      font: "geist",
      fontSize: 68,
      bold: true,
      italic: false,
      uppercase: false,
      primaryColor: "#F4EFE6",
      highlightColor: "#FF3B1F",
      outlineColor: "#0B0A09",
      outlineWidth: 6,
      shadow: 2,
      animation: "word-pop",
      position: "lower",
    },
  },
  {
    id: "editorial-serif",
    name: "Editorial Serif",
    description: "Instrument Serif italic with a soft cinematic fade.",
    style: {
      preset: "editorial-serif",
      font: "instrument-serif",
      fontSize: 82,
      bold: false,
      italic: true,
      uppercase: false,
      primaryColor: "#F4EFE6",
      highlightColor: "#FF3B1F",
      outlineColor: "#0B0A09",
      outlineWidth: 3,
      shadow: 0,
      animation: "fade",
      position: "lower",
    },
  },
  {
    id: "signal-impact",
    name: "Signal Impact",
    description: "Bebas Neue caps, moving Signal accent, stronger outline.",
    style: {
      preset: "signal-impact",
      font: "bebas-neue",
      fontSize: 92,
      bold: false,
      italic: false,
      uppercase: true,
      primaryColor: "#F4EFE6",
      highlightColor: "#FF3B1F",
      outlineColor: "#0B0A09",
      outlineWidth: 7,
      shadow: 3,
      animation: "word-pop",
      position: "lower",
    },
  },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { ...CAPTION_PRESETS[0].style };

export function defaultCaptionStyle(): CaptionStyle {
  return { ...DEFAULT_CAPTION_STYLE };
}

export function captionFont(id: CaptionFontId): CaptionFont {
  return CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0];
}

function isCaptionFont(value: string): value is CaptionFontId {
  return (FONT_IDS as string[]).includes(value);
}

function isAnimation(value: string): value is CaptionAnimation {
  return (ANIMATIONS as string[]).includes(value);
}

function isPosition(value: string): value is CaptionPosition {
  return (POSITIONS as string[]).includes(value);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const PRESET_IDS = new Set(CAPTION_PRESETS.map((p) => p.id));

function recordOf(input: unknown): Record<string, unknown> | null {
  return input !== null && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Validate an API-supplied CaptionStyle; empty array means valid. */
export function captionStyleErrors(input: unknown): string[] {
  const r = recordOf(input);
  if (!r) return ["captionStyle must be an object."];
  const errors: string[] = [];
  if (r.preset !== undefined && (typeof r.preset !== "string" || !PRESET_IDS.has(r.preset))) {
    errors.push(`captionStyle.preset must be one of: ${[...PRESET_IDS].join(", ")}.`);
  }
  if (r.font !== undefined && (typeof r.font !== "string" || !isCaptionFont(r.font))) {
    errors.push(`captionStyle.font must be one of: ${FONT_IDS.join(", ")}.`);
  }
  if (r.animation !== undefined && (typeof r.animation !== "string" || !isAnimation(r.animation))) {
    errors.push(`captionStyle.animation must be one of: ${ANIMATIONS.join(", ")}.`);
  }
  if (r.position !== undefined && (typeof r.position !== "string" || !isPosition(r.position))) {
    errors.push(`captionStyle.position must be one of: ${POSITIONS.join(", ")}.`);
  }
  for (const key of ["bold", "italic", "uppercase"] as const) {
    if (r[key] !== undefined && typeof r[key] !== "boolean") {
      errors.push(`captionStyle.${key} must be a boolean.`);
    }
  }
  for (const key of ["primaryColor", "highlightColor", "outlineColor"] as const) {
    if (r[key] !== undefined && (typeof r[key] !== "string" || !HEX.test(r[key] as string))) {
      errors.push(`captionStyle.${key} must be a #RRGGBB colour.`);
    }
  }
  for (const [key, min, max] of [
    ["fontSize", 44, 104],
    ["outlineWidth", 0, 12],
    ["shadow", 0, 8],
  ] as const) {
    if (
      r[key] !== undefined &&
      (typeof r[key] !== "number" || !Number.isFinite(r[key] as number) || (r[key] as number) < min || (r[key] as number) > max)
    ) {
      errors.push(`captionStyle.${key} must be a number between ${min} and ${max}.`);
    }
  }
  return errors;
}

/** Apply valid fields on top of the selected preset/default; safe for backfill. */
export function normalizeCaptionStyle(input: unknown): CaptionStyle {
  const r = recordOf(input);
  const requestedPreset =
    typeof r?.preset === "string" ? CAPTION_PRESETS.find((p) => p.id === r.preset) : undefined;
  const base = requestedPreset ?? CAPTION_PRESETS[0];
  const style: CaptionStyle = { ...base.style, preset: base.id };
  if (!r) return style;

  if (typeof r.font === "string" && isCaptionFont(r.font)) style.font = r.font;
  if (typeof r.animation === "string" && isAnimation(r.animation)) style.animation = r.animation;
  if (typeof r.position === "string" && isPosition(r.position)) style.position = r.position;
  for (const key of ["bold", "italic", "uppercase"] as const) {
    if (typeof r[key] === "boolean") style[key] = r[key] as boolean;
  }
  for (const key of ["primaryColor", "highlightColor", "outlineColor"] as const) {
    if (typeof r[key] === "string" && HEX.test(r[key] as string)) {
      style[key] = (r[key] as string).toUpperCase();
    }
  }
  for (const [key, min, max] of [
    ["fontSize", 44, 104],
    ["outlineWidth", 0, 12],
    ["shadow", 0, 8],
  ] as const) {
    if (typeof r[key] === "number" && Number.isFinite(r[key] as number)) {
      style[key] = clamp((r[key] as number) < min ? min : (r[key] as number) > max ? max : (r[key] as number), min, max);
    }
  }
  style.fontSize = Math.round(style.fontSize);
  return style;
}

/** Character width budget for manual 2-line wrapping (1080px safe zone). */
export function captionMaxLineChars(style: CaptionStyle): number {
  const base = style.font === "bebas-neue" ? 26 : style.font === "instrument-serif" ? 22 : 22;
  return clamp(Math.round(base * (68 / style.fontSize)), 12, 30);
}

export interface CaptionToken {
  w: string;
  /** Seconds relative to the clip start. Undefined for SRT-only transcripts. */
  start?: number;
  end?: number;
}

export interface CaptionCue {
  start: number;
  end: number;
  lines: CaptionToken[][];
  /** True when every token came from ASR word timings. */
  wordTimed: boolean;
}

function cleanWord(raw: string): string {
  return raw.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

function wrapTokens(tokens: CaptionToken[], maxChars: number): CaptionToken[][] {
  const lines: CaptionToken[][] = [];
  let line: CaptionToken[] = [];
  let lineLen = 0;
  for (const token of tokens) {
    if (line.length && lineLen + 1 + token.w.length > maxChars) {
      lines.push(line);
      line = [token];
      lineLen = token.w.length;
    } else {
      lineLen += (line.length ? 1 : 0) + token.w.length;
      line.push(token);
    }
  }
  if (line.length) lines.push(line);
  if (lines.length > 2) {
    lines[1] = lines.slice(1).flat();
    lines.length = 2;
  }
  return lines.length ? lines : [[{ w: "" }]];
}

function chunkWords(tokens: CaptionToken[]): CaptionToken[][] {
  const chunks: CaptionToken[][] = [];
  let chunk: CaptionToken[] = [];
  let chars = 0;
  for (const token of tokens) {
    if (chunk.length && (chunk.length >= 4 || chars + 1 + token.w.length > 34)) {
      chunks.push(chunk);
      chunk = [];
      chars = 0;
    }
    chars += (chunk.length ? 1 : 0) + token.w.length;
    chunk.push(token);
  }
  if (chunk.length) chunks.push(chunk);
  return chunks;
}

/**
 * Build caption cues for [clipStartSec, clipEndSec]. Uses ASR words when
 * present; otherwise falls back to whole-segment cues with no invented timings.
 */
export function buildCaptionCues(
  segments: TranscriptSegment[],
  clipStartSec: number,
  clipEndSec: number,
  style: CaptionStyle = DEFAULT_CAPTION_STYLE,
): CaptionCue[] {
  const clipLen = Math.max(0, clipEndSec - clipStartSec);
  const maxChars = captionMaxLineChars(style);
  const cues: CaptionCue[] = [];

  const toRelative = (t: number) => clamp(t - clipStartSec, 0, clipLen);

  for (const seg of [...segments].sort((a, b) => a.startSec - b.startSec)) {
    const segStart = Math.max(seg.startSec, clipStartSec);
    const segEnd = Math.min(seg.endSec, clipEndSec);
    if (segEnd <= segStart) continue;

    const timedWords = (seg.words ?? [])
      .filter((w) => w.end > clipStartSec && w.start < clipEndSec && cleanWord(w.w))
      .map<CaptionToken>((w) => ({
        w: cleanWord(w.w),
        start: toRelative(w.start),
        end: toRelative(w.end),
      }))
      .filter((w) => w.w.length > 0 && (w.end ?? 0) > (w.start ?? 0));

    if (timedWords.length > 0) {
      const chunks = chunkWords(timedWords);
      const segCues: CaptionCue[] = chunks.map((chunk, i) => {
        const first = chunk[0];
        const last = chunk[chunk.length - 1];
        const next = chunks[i + 1]?.[0];
        const start = Math.max(0, (first.start ?? 0) - 0.06);
        let end = Math.min(clipLen, (last.end ?? last.start ?? 0) + 0.18);
        if (next?.start !== undefined) end = Math.min(end, Math.max(start, next.start - 0.06));
        end = Math.min(end, toRelative(segEnd));
        if (end <= start) end = Math.min(clipLen, start + 0.15);
        return {
          start,
          end,
          lines: wrapTokens(chunk, maxChars),
          wordTimed: true,
        };
      });
      // Never overlap adjacent chunks inside one segment.
      for (let i = 0; i < segCues.length - 1; i += 1) {
        segCues[i].end = Math.min(segCues[i].end, segCues[i + 1].start);
      }
      cues.push(...segCues.filter((c) => c.end > c.start));
      continue;
    }

    const fallback = cleanWord(seg.text);
    const tokens = fallback.split(/\s+/).filter(Boolean).map<CaptionToken>((w) => ({ w }));
    if (!tokens.length) continue;
    cues.push({
      start: toRelative(segStart),
      end: toRelative(segEnd),
      lines: wrapTokens(tokens, maxChars),
      wordTimed: false,
    });
  }

  cues.sort((a, b) => a.start - b.start);
  for (let i = 0; i < cues.length - 1; i += 1) {
    if (cues[i].end > cues[i + 1].start) cues[i].end = cues[i + 1].start;
  }
  return cues.filter((c) => c.end > c.start);
}

function assTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const whole = Math.floor(s);
  const cs = Math.min(99, Math.round((s - whole) * 100));
  return `${h}:${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function srtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rest = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rest).padStart(3, "0")}`;
}

function bgr(hex: string): string {
  const raw = hex.replace("#", "").toUpperCase();
  return `${raw.slice(4, 6)}${raw.slice(2, 4)}${raw.slice(0, 2)}`;
}

function styleColour(hex: string, alpha = "00"): string {
  return `&H${alpha}${bgr(hex)}`;
}

function inlineColour(hex: string): string {
  return `&H${bgr(hex)}&`;
}

function escapeAss(text: string): string {
  return text.replace(/[{}]/g, "").replace(/\r?\n/g, " ");
}

function renderCueText(cue: CaptionCue, activeIndex: number | null, style: CaptionStyle): string {
  const flat = cue.lines.flat();
  let cursor = 0;
  return cue.lines
    .map((line) =>
      line
        .map((token) => {
          const index = cursor;
          cursor += 1;
          let text = escapeAss(style.uppercase ? token.w.toUpperCase() : token.w);
          if (activeIndex === index) {
            text =
              `{\\c${inlineColour(style.highlightColor)}\\fscx112\\fscy112\\t(0,110,\\fscx100\\fscy100)}` +
              text +
              `{\\c${inlineColour(style.primaryColor)}\\fscx100\\fscy100}`;
          }
          return text;
        })
        .join(" "),
    )
    .join("\\N");
}

function eventPrefix(style: CaptionStyle, fade: boolean): string {
  const align = style.position === "center" ? 5 : 2;
  const y = style.position === "center" ? 960 : 1560;
  return `{\\an${align}\\pos(540,${y})${fade ? "\\fad(140,90)" : ""}}`;
}

function dialogue(start: number, end: number, text: string): string {
  return `Dialogue: 0,${assTime(start)},${assTime(end)},Hukora,,0,0,0,,${text}`;
}

/** Build the ASS script burned by FFmpeg. Word-pop emits an event per active word. */
export function buildAss(cues: CaptionCue[], inputStyle: CaptionStyle = DEFAULT_CAPTION_STYLE): string {
  const style = normalizeCaptionStyle(inputStyle);
  const font = captionFont(style.font);
  const header = `[Script Info]
Title: Hukora captions
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hukora,${font.assFamily},${style.fontSize},${styleColour(style.primaryColor)},${styleColour(style.highlightColor)},${styleColour(style.outlineColor)},${styleColour(style.outlineColor, "64")},${style.bold ? -1 : 0},${style.italic ? -1 : 0},0,0,100,100,0,0,1,${style.outlineWidth},${style.shadow},2,48,48,360,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  for (const cue of cues) {
    const flat = cue.lines.flat();
    const canAnimateWords =
      style.animation === "word-pop" &&
      cue.wordTimed &&
      flat.length > 0 &&
      flat.every((token) => token.start !== undefined && token.end !== undefined);

    if (canAnimateWords) {
      for (let i = 0; i < flat.length; i += 1) {
        const start = i === 0 ? cue.start : Math.max(cue.start, flat[i].start ?? cue.start);
        const end =
          i === flat.length - 1
            ? cue.end
            : Math.max(start, flat[i + 1].start ?? cue.end);
        if (end <= start) continue;
        lines.push(
          dialogue(start, end, `${eventPrefix(style, false)}${renderCueText(cue, i, style)}`),
        );
      }
      continue;
    }

    const fade = style.animation !== "none";
    lines.push(dialogue(cue.start, cue.end, `${eventPrefix(style, fade)}${renderCueText(cue, null, style)}`));
  }
  return `${header}${lines.join("\n")}\n`;
}

/** Plain, portable subtitle sidecar (styling/animation lives only in the MP4 + ASS). */
export function buildSrt(cues: CaptionCue[]): string {
  return cues
    .map((cue, i) => {
      const text = cue.lines.map((line) => line.map((token) => token.w).join(" ")).join("\n");
      return `${i + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${text}`;
    })
    .join("\n\n")
    .concat(cues.length ? "\n" : "");
}
