import { describe, expect, it } from "vitest";
import { assessOriginalValue, contentWords, hookSimilarity, textSimilarity } from "../lib/similarity";

describe("hookSimilarity", () => {
  it("treats the same normalized hook as identical", () => {
    expect(hookSimilarity("Stop guessing.", "stop   guessing")).toBe(1);
  });

  it("stays below the 0.65 dedupe gate at roughly half overlap", () => {
    // {alpha, beta, gamma} vs {alpha, beta, delta} => 2 / 4
    expect(hookSimilarity("alpha beta gamma", "alpha beta delta")).toBeCloseTo(0.5, 6);
    expect(hookSimilarity("alpha beta gamma", "alpha beta delta")).toBeLessThan(0.65);
  });

  it("distinguishes 0.60 from 0.667 on the 0.65 gate", () => {
    // 3 common of 5 total = 0.60; 4 common of 6 total = 0.667.
    const atSixTenths = hookSimilarity("alpha beta gamma delta", "alpha beta gamma epsilon");
    const aboveGate = hookSimilarity("alpha beta gamma delta epsilon", "alpha beta gamma delta zeta");
    expect(atSixTenths).toBeCloseTo(0.6, 6);
    expect(atSixTenths).toBeLessThan(0.65);
    expect(aboveGate).toBeGreaterThan(0.65);
  });

  it("drops stopwords while keeping the meaningful vocabulary", () => {
    const words = [...contentWords("the retry loop is just a way to fail slower")].sort();
    expect(words).toEqual(["fail", "loop", "retry", "slower", "way"]);
    expect(textSimilarity("alpha beta", "alpha gamma")).toBeCloseTo(1 / 3, 6);
  });
});

describe("assessOriginalValue (Rule 3)", () => {
  it("passes when instruction, explanation and quantified evidence all appear", () => {
    const result = assessOriginalValue(
      "Here's how you can do this because step 1 and step 2 saved us.",
    );
    expect(result.status).toBe("pass");
    expect(result.reasons[0]).toContain("Original-value layer present");
  });

  it("warns when only one teaching/commentary marker is present", () => {
    const result = assessOriginalValue("This is the reason we ship on Fridays.");
    expect(result.status).toBe("warn");
    expect(result.reasons[0]).toContain("Thin original-value layer");
  });

  it("fails a crop-and-captions window with no original layer", () => {
    const result = assessOriginalValue("We went to the store and bought milk.");
    expect(result.status).toBe("fail");
    expect(result.reasons.join(" ")).toContain("crop + captions alone fail Rule 3");
  });
});
