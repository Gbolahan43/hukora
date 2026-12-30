import { describe, expect, it } from "vitest";
import {
  CAPTION_FONTS,
  CAPTION_PRESETS,
  DEFAULT_CAPTION_STYLE,
  buildAss,
  buildCaptionCues,
  buildSrt,
  captionStyleErrors,
  defaultCaptionStyle,
  normalizeCaptionStyle,
} from "../lib/captions";
import { parseTimedTranscript } from "../lib/transcript";
import type { TranscriptSegment } from "../lib/ledger-types";

function wordSegment(): TranscriptSegment {
  return {
    id: "seg-words",
    videoId: "ep-test",
    startSec: 5,
    endSec: 9,
    speaker: "Speaker 1",
    text: "One two three four five",
    confidence: 0.9,
    words: [
      { w: "One", start: 5, end: 5.5 },
      { w: "two", start: 5.5, end: 6 },
      { w: "three", start: 6, end: 6.5 },
      { w: "four", start: 6.5, end: 7 },
      { w: "five", start: 7, end: 7.5 },
    ],
    createdAt: "2026-12-29T00:00:00.000Z",
  };
}

function noWordsSegment(): TranscriptSegment {
  return {
    id: "seg-srt",
    videoId: "ep-test",
    startSec: 10,
    endSec: 20,
    speaker: "Speaker 1",
    text: "Hello world from Hukora",
    confidence: null,
    createdAt: "2026-12-29T00:00:00.000Z",
  };
}

describe("caption presets and validation", () => {
  it("offers three fonts and three presets, with a cloneable classic default", () => {
    expect(CAPTION_FONTS.map((f) => f.id)).toEqual(["geist", "instrument-serif", "bebas-neue"]);
    expect(CAPTION_PRESETS).toHaveLength(3);
    const copy = defaultCaptionStyle();
    copy.fontSize = 1;
    expect(DEFAULT_CAPTION_STYLE.fontSize).toBe(68);
  });

  it("accepts a valid style and rejects invalid colours, fonts, modes and ranges", () => {
    expect(captionStyleErrors(DEFAULT_CAPTION_STYLE)).toEqual([]);
    const errors = captionStyleErrors({
      font: "comic-sans",
      animation: "spin",
      position: "top",
      primaryColor: "#abc",
      fontSize: 999,
      outlineWidth: -1,
      shadow: 9,
      bold: "yes",
    });
    expect(errors.join(" ")).toContain("captionStyle.font");
    expect(errors.join(" ")).toContain("captionStyle.animation");
    expect(errors.join(" ")).toContain("captionStyle.position");
    expect(errors.join(" ")).toContain("captionStyle.primaryColor");
    expect(errors.join(" ")).toContain("captionStyle.fontSize");
    expect(errors.join(" ")).toContain("captionStyle.outlineWidth");
    expect(errors.join(" ")).toContain("captionStyle.shadow");
    expect(errors.join(" ")).toContain("captionStyle.bold");
  });

  it("normalizes a preset plus overrides and clamps numeric ranges", () => {
    const style = normalizeCaptionStyle({
      preset: "editorial-serif",
      fontSize: 999,
      primaryColor: "#abc",
      font: "bebas-neue",
    });
    expect(style.preset).toBe("editorial-serif");
    expect(style.font).toBe("bebas-neue");
    expect(style.fontSize).toBe(104);
    expect(style.primaryColor).toBe("#F4EFE6");
    expect(style.animation).toBe("fade");
  });
});

describe("buildCaptionCues", () => {
  it("chunks word-timed ASR into 4-word cues relative to the clip window", () => {
    const cues = buildCaptionCues([wordSegment()], 5, 20, DEFAULT_CAPTION_STYLE);
    expect(cues).toHaveLength(2);
    expect(cues.every((c) => c.wordTimed)).toBe(true);
    expect(cues[0].lines.flat().map((t) => t.w)).toEqual(["One", "two", "three", "four"]);
    expect(cues[1].lines.flat().map((t) => t.w)).toEqual(["five"]);
    expect(cues[0].start).toBe(0);
    expect(cues[0].lines.flat()[0].start).toBe(0);
    expect(cues[0].end).toBeCloseTo(1.94, 2);
    expect(cues[1].start).toBeCloseTo(1.94, 2);
    expect(cues[1].end).toBeCloseTo(2.68, 2);
  });

  it("falls back to segment cadence without inventing word timings", () => {
    const cues = buildCaptionCues([noWordsSegment()], 10, 20, DEFAULT_CAPTION_STYLE);
    expect(cues).toHaveLength(1);
    expect(cues[0].start).toBe(0);
    expect(cues[0].end).toBe(10);
    expect(cues[0].wordTimed).toBe(false);
    expect(cues[0].lines.flat().every((t) => t.start === undefined && t.end === undefined)).toBe(true);
    expect(cues[0].lines.flat().map((t) => t.w).join(" ")).toBe("Hello world from Hukora");
  });

  it("drops segments that do not overlap the clip window", () => {
    expect(buildCaptionCues([wordSegment()], 20, 30, DEFAULT_CAPTION_STYLE)).toEqual([]);
  });
});

describe("ASS and SRT output", () => {
  it("emits one exported line per active word for word-pop and uses the selected font/colours", () => {
    const cues = buildCaptionCues([wordSegment()], 5, 20, DEFAULT_CAPTION_STYLE);
    const ass = buildAss(cues, { ...DEFAULT_CAPTION_STYLE, font: "instrument-serif", animation: "word-pop" });
    expect(ass).toContain("Style: Hukora,Instrument Serif,68,&H00E6EFF4,&H001F3BFF");
    expect((ass.match(/^Dialogue:/gm) ?? []).length).toBe(5);
    expect(ass).toContain("\\c&H1F3BFF&");
    expect(ass).toContain("\\fscx112");
    expect(ass).not.toContain("\\fad(");
  });

  it("uses one line per cue for fade/none and emits the fade tag only for fade", () => {
    const cues = buildCaptionCues([wordSegment()], 5, 20, DEFAULT_CAPTION_STYLE);
    const fade = buildAss(cues, { ...DEFAULT_CAPTION_STYLE, animation: "fade" });
    const none = buildAss(cues, { ...DEFAULT_CAPTION_STYLE, animation: "none" });
    expect((fade.match(/^Dialogue:/gm) ?? []).length).toBe(2);
    expect(fade).toContain("\\fad(140,90)");
    expect((none.match(/^Dialogue:/gm) ?? []).length).toBe(2);
    expect(none).not.toContain("\\fad(");
  });

  it("honours uppercase and keeps the SRT round-trippable", () => {
    const cues = buildCaptionCues([wordSegment()], 5, 20, DEFAULT_CAPTION_STYLE);
    const ass = buildAss(cues, { ...DEFAULT_CAPTION_STYLE, animation: "none", uppercase: true });
    expect(ass).toContain("ONE TWO THREE FOUR");
    const parsed = parseTimedTranscript(buildSrt(cues));
    expect(parsed).toHaveLength(2);
    expect(parsed[0].text).toBe("One two three four");
    expect(parsed[0].startSec).toBe(0);
  });
});
