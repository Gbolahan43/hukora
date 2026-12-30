import { describe, expect, it } from "vitest";
import {
  detectTranscriptKind,
  parsePlainTranscript,
  parseTimeToSec,
  parseTimedTranscript,
  secToClock,
} from "../lib/transcript";

describe("parseTimedTranscript", () => {
  it("parses SRT timestamps, text and speaker labels", () => {
    const raw = `1
00:00:01,000 --> 00:00:02,500
Speaker 1: Hello world

2
00:00:03,250 --> 00:00:04,750
Host: Second line`;
    expect(parseTimedTranscript(raw)).toEqual([
      { startSec: 1, endSec: 2.5, speaker: "Speaker 1", text: "Hello world", confidence: null },
      { startSec: 3.25, endSec: 4.75, speaker: "Host", text: "Second line", confidence: null },
    ]);
  });

  it("parses VTT while skipping the WEBVTT header and inline tags", () => {
    const raw = `WEBVTT

00:00:05.000 --> 00:00:07.000
One: <b>This</b> is a VTT cue`;
    expect(parseTimedTranscript(raw)).toEqual([
      { startSec: 5, endSec: 7, speaker: "One", text: "This is a VTT cue", confidence: null },
    ]);
  });

  it("sorts cues by start time", () => {
    const raw = `00:00:09,000 --> 00:00:10,000
Later

00:00:02,000 --> 00:00:03,000
Earlier`;
    expect(parseTimedTranscript(raw).map((s) => s.text)).toEqual(["Earlier", "Later"]);
  });
});

describe("plain and fallback transcripts", () => {
  it("parses plain text into 6-second segments and honours speaker labels", () => {
    expect(parsePlainTranscript("Host: One\nSpeaker 1: Two")).toEqual([
      { startSec: 0, endSec: 6, speaker: "Host", text: "One", confidence: null },
      { startSec: 6, endSec: 12, speaker: "Speaker 1", text: "Two", confidence: null },
    ]);
  });

  it("detects transcript kinds without guessing on plain text", () => {
    expect(detectTranscriptKind("WEBVTT\n\n00:00.000 --> 00:01.000\nx")).toBe("vtt");
    expect(detectTranscriptKind("1\n00:00:01,000 --> 00:00:02,000\nx")).toBe("srt");
    expect(detectTranscriptKind("just words")).toBe("txt");
  });
});

describe("time helpers", () => {
  it("parses mm:ss, hh:mm:ss and raw seconds", () => {
    expect(parseTimeToSec("12:04")).toBe(724);
    expect(parseTimeToSec("1:02:03")).toBe(3723);
    expect(parseTimeToSec("724")).toBe(724);
    expect(parseTimeToSec("not a time")).toBeNull();
  });

  it("formats clock labels for the editor", () => {
    expect(secToClock(0)).toBe("0:00");
    expect(secToClock(59)).toBe("0:59");
    expect(secToClock(3661)).toBe("1:01:01");
  });
});
