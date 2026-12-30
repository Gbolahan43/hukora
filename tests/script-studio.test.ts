import { describe, expect, it } from "vitest";
import {
  applyTextToScript,
  composeScriptText,
  draftScript,
  scriptToSpeech,
} from "../lib/script-studio";
import type { ClipRecord, ScriptRecord, TranscriptSegment } from "../lib/ledger-types";

function makeClip(overrides: Partial<ClipRecord> = {}): ClipRecord {
  return {
    id: "clip-test",
    videoId: "ep-test",
    workspaceId: "ws-test",
    title: "Test clip",
    startSec: 10,
    endSec: 40,
    durationSec: 30,
    topicTags: [],
    predictedScore: 70,
    predictedRetentionPct: 68,
    scoreReasons: [],
    framingMode: "face-track-crop",
    status: "draft",
    createdBy: "operator",
    createdAt: "2026-12-29T00:00:00.000Z",
    ...overrides,
  };
}

function makeSegment(text: string): TranscriptSegment {
  return {
    id: "seg-1",
    videoId: "ep-test",
    startSec: 10,
    endSec: 40,
    speaker: "Speaker 1",
    text,
    confidence: null,
    createdAt: "2026-12-29T00:00:00.000Z",
  };
}

describe("script composition", () => {
  it("joins only non-empty paragraphs", () => {
    expect(composeScriptText(" Hook ", ["Point one", "", "Point two"], " CTA ")).toBe(
      "Hook\n\nPoint one\n\nPoint two\n\nCTA",
    );
  });

  it("flattens a script into speech with no stray whitespace", () => {
    expect(scriptToSpeech({ hook: "Hook.", points: ["Point one", "Point two"], cta: "CTA." })).toBe(
      "Hook. Point one Point two CTA.",
    );
  });

  it("folds free-text edits back into hook, points and CTA", () => {
    const script: ScriptRecord = {
      id: "script-1",
      clipId: "clip-test",
      workspaceId: "ws-test",
      title: "Test clip",
      hook: "",
      points: [],
      cta: "",
      fullText: "",
      status: "draft",
      disclosureRequired: false,
      createdAt: "2026-12-29T00:00:00.000Z",
      updatedAt: "2026-12-29T00:00:00.000Z",
    };
    applyTextToScript(script, "New hook\n\nPoint A\n\nPoint B\n\nNew CTA");
    expect(script.hook).toBe("New hook");
    expect(script.points).toEqual(["Point A", "Point B"]);
    expect(script.cta).toBe("New CTA");
    expect(script.fullText).toBe("New hook\n\nPoint A\n\nPoint B\n\nNew CTA");
  });

  it("handles one- and two-paragraph scripts without inventing points", () => {
    const script: ScriptRecord = {
      id: "script-1",
      clipId: "clip-test",
      workspaceId: "ws-test",
      title: "Test clip",
      hook: "",
      points: ["old"],
      cta: "old",
      fullText: "",
      status: "draft",
      disclosureRequired: false,
      createdAt: "2026-12-29T00:00:00.000Z",
      updatedAt: "2026-12-29T00:00:00.000Z",
    };
    applyTextToScript(script, "Only a hook");
    expect(script.hook).toBe("Only a hook");
    expect(script.points).toEqual([]);
    expect(script.cta).toBe("");
    applyTextToScript(script, "Hook\n\nOne body paragraph");
    expect(script.points).toEqual(["One body paragraph"]);
    expect(script.cta).toBe("");
  });
});

describe("draftScript", () => {
  it("uses the selected hook, scores teaching sentences into points, and stays an unapproved draft", () => {
    const draft = draftScript(
      makeClip({ selectedHook: "Stop guessing at retention." }),
      [
        makeSegment(
          "Stop guessing at retention. We measured 12 runs because the result explains the pattern. This is why 3 tests matter.",
        ),
      ],
    );
    expect(draft.hook).toBe("Stop guessing at retention.");
    expect(draft.status).toBe("draft");
    expect(draft.disclosureRequired).toBe(false);
    expect(draft.points).toContain("We measured 12 runs because the result explains the pattern.");
    expect(draft.points).toContain("This is why 3 tests matter.");
    expect(draft.cta).toContain("Follow");
    expect(draft.fullText).toContain(draft.hook);
  });

  it("falls back to the clip title when there is no hook and no usable sentence", () => {
    const draft = draftScript(makeClip({ selectedHook: undefined, title: "A silent clip" }), [
      { ...makeSegment("Short."), text: "Short." },
    ]);
    expect(draft.hook).toBe("A silent clip");
    expect(draft.points).toEqual([]);
  });
});
