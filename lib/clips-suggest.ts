/**
 * Moment suggestion (basic Slice 3) — deterministic, explainable.
 * Scores candidate windows from transcript text + segment timing only
 * (no black-box "virality score", no invented claims): every suggestion
 * carries its factor scores and plain-language reasons, including honest
 * negatives. The Claude-ranking adapter can replace/augment this later
 * behind the same interface; predictions are stamped into the ledger at
 * suggestion time by the route, exactly like operator-logged clips.
 */
import type { TranscriptSegment } from "./ledger-types";
import { hookSimilarity } from "./similarity";

export interface ClipSuggestion {
  startSec: number;
  endSec: number;
  durationSec: number;
  title: string;
  hookText: string;
  hookType: string;
  hookVariants: string[];
  score: number; // 0-100 weighted rubric output
  predictedRetentionPct: number;
  scoreReasons: string[];
  factorScores: Record<string, number>;
}

const MIN_DUR = 15;
const MAX_DUR = 90;
const PRONOUN_START = /^(it|this|that|they|he|she|we|you|and|but|so|then)\b/i;
const NEGATION = /\b(never|nobody|no one|nothing|nobody|mistake|wrong|hate|secret|truth|stop)\b/i;
const PAYOFF = /\b(so|therefore|means|result|finally|that'?s why|because)\b/i;

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function firstSentence(text: string): string {
  const m = text.match(/^[^.!?]+[.!?]?/);
  return (m ? m[0] : text).trim();
}

function wordSet(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9']+/g) ?? []);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / (a.size + b.size - inter);
}

interface ScoredWindow {
  from: number;
  to: number;
  suggestion: ClipSuggestion;
  words: Set<string>;
}

/** Alternate opening lines from inside the window: the actual first line,
 *  plus the strongest claim-like sentences (numbers/questions/stance).
 *  Deduplicated by wording similarity; the speaker's words only. */
function buildHookVariants(segmentsInWindow: TranscriptSegment[], first: string): string[] {
  const text = segmentsInWindow.map((s) => s.text).join(" ");
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length >= 12);
  const scored = sentences.map((s) => {
    let sc = 0;
    if (/\d/.test(s)) sc += 2;
    if (s.includes("?")) sc += 2;
    if (/\b(never|nobody|mistake|secret|truth|stop)\b/i.test(s)) sc += 1;
    if (/\byou(r)?\b/i.test(s)) sc += 1;
    return { s, sc };
  });
  const ranked = scored.filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).map((x) => x.s);
  const out: string[] = [first];
  for (const cand of ranked) {
    if (out.length >= 3) break;
    if (out.some((o) => hookSimilarity(o, cand) > 0.65)) continue;
    out.push(cand.slice(0, 160));
  }
  return out;
}

function scoreWindow(segments: TranscriptSegment[], from: number, to: number): ScoredWindow {
  const win = segments.slice(from, to + 1);
  const startSec = win[0].startSec;
  const endSec = win[win.length - 1].endSec;
  const durationSec = Math.max(1, Math.round(endSec - startSec));
  const text = win.map((s) => s.text).join(" ");
  const firstText = win[0].text.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const unique = new Set(words.map((w) => w.toLowerCase()));
  const firstSentenceText = firstSentence(firstText);

  // --- factors (0..1) ---
  let hook = 0.3;
  if (/\d/.test(firstSentenceText)) hook += 0.2;
  if (firstSentenceText.includes("?")) hook += 0.15;
  if (NEGATION.test(firstSentenceText)) hook += 0.15;
  if (/\byou(r)?\b/i.test(firstSentenceText)) hook += 0.1;
  if (/^(what|how|why|stop)\b/i.test(firstSentenceText)) hook += 0.1;
  if (PRONOUN_START.test(firstText)) hook -= 0.18;
  hook = clamp01(hook);

  const lastText = win[win.length - 1].text.trim();
  const endsTerminal = /[.!?]["']?$/.test(lastText);
  const sentenceCount = (text.match(/[.!?]+/g) ?? []).length;
  let completeness = endsTerminal ? 0.45 : 0.1;
  if (sentenceCount >= 2) completeness += 0.25;
  const lastThird = win.slice(Math.max(0, win.length - Math.ceil(win.length / 3))).map((s) => s.text).join(" ");
  const hasPayoff = PAYOFF.test(lastThird);
  if (hasPayoff) completeness += 0.3;
  completeness = clamp01(completeness);

  const densityBase = words.length ? unique.size / words.length : 0;
  const numbers = (text.match(/\d+/g) ?? []).length;
  const density = clamp01(densityBase * 0.85 + Math.min(0.15, numbers * 0.03));

  const wps = words.length / Math.max(1, endSec - startSec);
  const pace = clamp01(1 - Math.min(1, Math.abs(wps - 2.6) / 2.2));

  let standalone = 0.55;
  if (PRONOUN_START.test(firstText)) standalone -= 0.25;
  if (firstText.split(/\s+/).length >= 4) standalone += 0.2;
  // a capitalised word beyond the first suggests a named subject
  if (/^[A-Z][a-z]+ [a-z]*\b[A-Z][a-z]+/.test(firstText) || /\s[A-Z][a-z]+/.test(firstText.slice(2))) standalone += 0.15;
  standalone = clamp01(standalone);

  const factors: Record<string, number> = {
    hookStrength: Math.round(hook * 100) / 100,
    standaloneComprehension: Math.round(standalone * 100) / 100,
    informationDensity: Math.round(density * 100) / 100,
    emotionalEnergy: Math.round(pace * 100) / 100,
    completeness: Math.round(completeness * 100) / 100,
    topicDiversity: 0.5, // pack-level; adjusted during selection
  };

  const weighted =
    hook * 0.3 +
    completeness * 0.2 +
    density * 0.15 +
    pace * 0.15 +
    standalone * 0.1 +
    0.5 * 0.1;
  const score = Math.round(weighted * 100);
  const predictedRetentionPct = Math.min(85, Math.max(40, Math.round(40 + score * 0.4)));

  // --- plain-language reasons (honest scores: wins AND warnings) ---
  const reasons: string[] = [];
  if (hook >= 0.65) reasons.push(`Strong opener: “${firstSentenceText.slice(0, 48)}${firstSentenceText.length > 48 ? "…" : ""}”`);
  else if (PRONOUN_START.test(firstText)) reasons.push("Opens mid-thought (pronoun start) — consider trimming to the claim");
  if (/\d/.test(firstSentenceText)) reasons.push("Opens with a number/result");
  if (completeness >= 0.7) reasons.push(hasPayoff ? "Complete claim → payoff arc" : "Complete thought, ends cleanly");
  else if (!endsTerminal) reasons.push("Ends mid-sentence — extend the out-point");
  if (pace >= 0.75) reasons.push(`Steady pace (${wps.toFixed(1)} words/sec)`);
  if (density >= 0.75) reasons.push("Information-dense wording");
  if (standalone <= 0.4) reasons.push("Weak standalone start — a cold viewer may miss the subject");
  if (reasons.length === 0) reasons.push("Solid complete moment with even pacing");
  const scoreReasons = reasons.slice(0, 4);

  const hookType = firstSentenceText.includes("?")
    ? "question"
    : /\d/.test(firstSentenceText)
      ? "number/result"
      : /mistake|wrong/i.test(firstSentenceText)
        ? "mistake warning"
        : /never|nobody|no one/i.test(firstSentenceText)
          ? "contrarian"
          : "bold claim";

  const titleRaw = firstSentenceText.replace(/\s+/g, " ").trim();
  const title = titleRaw.length > 64 ? `${titleRaw.slice(0, 61)}…` : titleRaw || "Untitled moment";

  return {
    from,
    to,
    words: wordSet(text),
    suggestion: {
      startSec: Math.round(startSec * 10) / 10,
      endSec: Math.round(endSec * 10) / 10,
      durationSec,
      title,
      hookText: firstSentenceText.slice(0, 160),
      hookVariants: buildHookVariants(win, firstSentenceText.slice(0, 160)),
      hookType,
      score,
      predictedRetentionPct,
      scoreReasons,
      factorScores: factors,
    },
  };
}

/**
 * Suggest up to `count` non-overlapping moments (15–90 s), ranked by the
 * rubric, de-duplicated by time overlap and word overlap (topic diversity).
 */
export function suggestMoments(segments: TranscriptSegment[], count = 5): ClipSuggestion[] {
  if (!segments.length) return [];
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const candidates: ScoredWindow[] = [];

  for (let i = 0; i < sorted.length; i++) {
    for (let j = i; j < sorted.length; j++) {
      const dur = sorted[j].endSec - sorted[i].startSec;
      if (dur > MAX_DUR) break;
      if (dur < MIN_DUR) continue;
      candidates.push(scoreWindow(sorted, i, j));
    }
  }
  // Short-file fallback: whole transcript as one candidate if nothing hit MIN_DUR.
  if (!candidates.length) {
    const total = sorted[sorted.length - 1].endSec - sorted[0].startSec;
    if (total >= 5) candidates.push(scoreWindow(sorted, 0, sorted.length - 1));
  }

  candidates.sort((a, b) => b.suggestion.score - a.suggestion.score);
  const accepted: ScoredWindow[] = [];
  for (const cand of candidates) {
    if (accepted.length >= count) break;
    const overlaps = accepted.some((a) => cand.from <= a.to && a.from <= cand.to);
    if (overlaps) continue;
    const tooSimilar = accepted.some((a) => jaccard(a.words, cand.words) > 0.4);
    if (tooSimilar) continue;
    // Same opening line repeated elsewhere in the talk = same Short twice.
    const sameHook = accepted.some((a) => hookSimilarity(a.suggestion.hookText, cand.suggestion.hookText) > 0.65);
    if (sameHook) continue;
    // pack-level diversity factor now known
    cand.suggestion.factorScores.topicDiversity = accepted.length === 0 ? 0.8 : 0.6;
    accepted.push(cand);
  }

  return accepted
    .sort((a, b) => b.suggestion.score - a.suggestion.score)
    .map((c) => c.suggestion);
}
