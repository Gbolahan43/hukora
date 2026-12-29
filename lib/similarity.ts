/**
 * Text similarity + original-value assessment (Slice 3 proper).
 *
 * Rule 4 (no mass production): a new Short too similar to one already
 * posted — wording/hook/structure — warns before posting.
 * Rule 3 (original value required): a Short must carry commentary, an
 * original script, or a clear teaching layer. Crop + captions + music
 * alone fail. This module scores the transcript window for teaching /
 * commentary markers with transparent heuristics — it never invents a
 * reason; every verdict lists the markers it found (or didn't).
 */

const STOPWORDS = new Set(
  "the a an and or but so then is are was were be been being to of in on for with as at by it its this that these those i you he she we they do does did will would can could should have has had not no yes just like really very get got gonna wanna".split(" "),
);

export function contentWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().match(/[a-z0-9']+/g) ?? []) {
    if (w.length >= 2 && !STOPWORDS.has(w)) out.add(w);
  }
  return out;
}

export function jaccardSets(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / (a.size + b.size - inter);
}

/** Word-overlap similarity (0..1) between two texts, stopwords removed. */
export function textSimilarity(a: string, b: string): number {
  return jaccardSets(contentWords(a), contentWords(b));
}

/** Hook-line similarity — the opening line is what viewers/algorithms pattern-match on. */
export function hookSimilarity(a: string, b: string): number {
  const na = a.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const nb = b.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (na && na === nb) return 1;
  return textSimilarity(a, b);
}

export interface SimilarRef {
  title: string;
  text: string;
}

/** Most similar reference text; returns score 0..1 (0 when no refs). */
export function findMostSimilar(
  text: string,
  refs: SimilarRef[],
): { title: string; score: number } | null {
  let best: { title: string; score: number } | null = null;
  for (const r of refs) {
    const score = textSimilarity(text, r.text);
    if (!best || score > best.score) best = { title: r.title, score };
  }
  return best;
}

export type OriginalValueStatus = "pass" | "warn" | "fail";

export interface OriginalValueAssessment {
  status: OriginalValueStatus;
  reasons: string[];
}

const MARKER_GROUPS: { id: string; label: string; re: RegExp }[] = [
  {
    id: "instructional",
    label: "direct instruction to the viewer",
    re: /\bhere'?s how\b|\byou (can|should|need|just|have to|want to)\b|\bstep \d\b|\blet'?s (start|look|see|do)\b|\btry this\b|\bdo this\b|\bfirst[, ]|\bnext[, ]|\bfinally\b/i,
  },
  {
    id: "explanatory",
    label: "explanation (because / which means / that's why)",
    re: /\bbecause\b|\bwhich means\b|\bthat'?s why\b|\bso that\b|\bin other words\b|\bthe reason\b|\bworks by\b|\bmeans that\b/i,
  },
  {
    id: "stance",
    label: "original stance or warning (mistake / secret / nobody)",
    re: /\b(mistake|secret|nobody|never|stop doing|truth is|wrong with|most people)\b/i,
  },
  {
    id: "quantified",
    label: "concrete numbers or results stated",
    re: /\d/,
  },
];

/**
 * Assess whether a clip window carries an original-value layer
 * (teaching / commentary / stance) beyond the raw footage + captions.
 * Deterministic heuristics over the speaker's own words.
 */
export function assessOriginalValue(text: string): OriginalValueAssessment {
  const hits: string[] = [];
  for (const g of MARKER_GROUPS) {
    if (g.id === "quantified") {
      if ((text.match(/\d+/g) ?? []).length >= 2) hits.push(g.label);
    } else if (g.re.test(text)) {
      hits.push(g.label);
    }
  }
  if (hits.length >= 2) {
    return {
      status: "pass",
      reasons: [`Original-value layer present: ${hits.join(" + ")}.`],
    };
  }
  if (hits.length === 1) {
    return {
      status: "warn",
      reasons: [
        `Thin original-value layer (${hits[0]}) — Rule 3 wants commentary, a script, or a clear teaching point. Consider adding one before posting.`,
      ],
    };
  }
  return {
    status: "fail",
    reasons: [
      "No original-value layer found in this window — crop + captions alone fail Rule 3.",
      "Add commentary/voiceover, an original script, or a clear teaching point (Script Studio, Slice 4) before posting.",
    ],
  };
}
