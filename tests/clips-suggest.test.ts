import { describe, expect, it } from "vitest";
import { suggestMoments } from "../lib/clips-suggest";
import type { TranscriptSegment } from "../lib/ledger-types";

function segment(text: string, startSec: number, endSec: number): TranscriptSegment {
  return {
    id: `seg-${startSec}`,
    videoId: "ep-test",
    startSec,
    endSec,
    speaker: "Speaker 1",
    text,
    confidence: null,
    createdAt: "2026-12-29T00:00:00.000Z",
  };
}

describe("suggestMoments", () => {
  it("returns no suggestions for an empty transcript", () => {
    expect(suggestMoments([], 5)).toEqual([]);
  });

  it("uses the short-file fallback instead of inventing windows that miss the 15s minimum", () => {
    const suggestions = suggestMoments(
      [segment("Nobody believes the demo. They believe the deploy.", 0, 10)],
      5,
    );
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].startSec).toBe(0);
    expect(suggestions[0].endSec).toBe(10);
    expect(suggestions[0].score).toBeGreaterThanOrEqual(0);
    expect(suggestions[0].score).toBeLessThanOrEqual(100);
    expect(suggestions[0].scoreReasons.length).toBeGreaterThan(0);
  });

  it("keeps hook variants unique and grounded in the speaker's words", () => {
    const [suggestion] = suggestMoments(
      [
        segment(
          "Nobody believes the demo. Nobody believes the demo. They believe the deploy.",
          0,
          20,
        ),
      ],
      1,
    );
    expect(suggestion.hookText).toBe("Nobody believes the demo.");
    expect(new Set(suggestion.hookVariants).size).toBe(suggestion.hookVariants.length);
    expect(suggestion.hookVariants[0]).toBe(suggestion.hookText);
  });
});
