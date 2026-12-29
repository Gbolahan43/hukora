/**
 * Single consistent sample dataset for both UI directions.
 * One 45-minute two-person AI podcast → 8 clips, 3 hooks each, 1 music risk.
 * UI must label this "Sample data".
 */

export type ClipStatus = "pending" | "accepted" | "rejected" | "edit-requested";
export type SafetyLevel = "pass" | "review";

export interface HookOption {
  id: string;
  label: "A" | "B" | "C";
  text: string;
  reason: string;
  predictedScore: number; // 0–100, internal prediction (not a promise)
}

export interface SafetyCheck {
  id: string;
  label: string;
  status: SafetyLevel;
  detail: string;
}

export interface Clip {
  id: string;
  rank: number;
  title: string;
  startTime: string; // mm:ss in source
  durationSec: number;
  topic: string;
  speakers: string; // who is talking in this clip
  transcriptExcerpt: string;
  whyThisClip: string[];
  hookType: string;
  expectedRetention: number; // % predicted average retention
  hooks: HookOption[];
  selectedHookId: string;
  status: ClipStatus;
  musicRisk: boolean;
  musicRiskNote?: string;
  posterSeed: number; // deterministic poster variation
  audio: {
    before: { noiseFloorDb: number; loudnessLufs: number };
    after: { noiseFloorDb: number; loudnessLufs: number };
  };
}

export interface Project {
  id: string;
  title: string;
  episode: string;
  guest: string;
  durationMin: number;
  format: string;
  sourceLabel: string;
}

export const SAMPLE_PROJECT: Project = {
  id: "proj-shipping-small-24",
  title: "Shipping Small: AI Products",
  episode: "Ep. 24 — Agents in Production",
  guest: "with Devon Okafor, engineering lead",
  durationMin: 45,
  format: "Two-person podcast",
  sourceLabel: "Sample data",
};

const pass = (label: string, detail: string): SafetyCheck => ({ id: label, label, status: "pass", detail });
const review = (label: string, detail: string): SafetyCheck => ({ id: label, label, status: "review", detail });

export function checksForClip(clip: Clip): SafetyCheck[] {
  const checks: SafetyCheck[] = [
    pass("Length", `${clip.durationSec}s — inside the 3-minute Shorts limit`),
    pass("Format", "9:16 · 1080×1920 · captions inside safe zones"),
    pass("Audio", "Cleaned to −14 LUFS, peaks under −1 dBTP"),
    pass("Captions", "Burned-in captions from corrected transcript"),
  ];
  if (clip.musicRisk) {
    checks.push(
      review(
        "Music risk",
        clip.musicRiskNote ??
          "Music detected under the opening line. Hukora flags risks — it cannot guarantee a clip is claim-free. Platforms run their own checks at upload.",
      ),
    );
  } else {
    checks.push(pass("Music", "Dialogue only — no music detected in this segment"));
  }
  return checks;
}

export const SAMPLE_CLIPS: Clip[] = [
  {
    id: "clip-1",
    rank: 1,
    title: "The deploy is the demo",
    startTime: "12:04",
    durationSec: 42,
    topic: "Agents in production",
    speakers: "Maya Chen",
    transcriptExcerpt:
      "“Nobody believes the demo. They believe the deploy. If it isn’t running for a real user on Friday, it’s a science project.”",
    whyThisClip: [
      "Opens on the strongest line in the episode — no greeting, no setup.",
      "Self-contained argument: claim, evidence, payoff in 42 seconds.",
      "Contrarian framing travels well to cold audiences.",
    ],
    hookType: "Bold claim",
    expectedRetention: 72,
    selectedHookId: "c1-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 3,
    audio: { before: { noiseFloorDb: -38, loudnessLufs: -19 }, after: { noiseFloorDb: -54, loudnessLufs: -14 } },
    hooks: [
      { id: "c1-a", label: "A", text: "Nobody believes the demo. They believe the deploy.", reason: "The clip's own strongest sentence, unedited.", predictedScore: 91 },
      { id: "c1-b", label: "B", text: "If it isn’t running for a real user on Friday, it’s a science project.", reason: "Deadline tension — clear stakes in the first line.", predictedScore: 84 },
      { id: "c1-c", label: "C", text: "We deleted our demo environment. Best decision we made.", reason: "Story open; payoff arrives a beat later.", predictedScore: 76 },
    ],
  },
  {
    id: "clip-2",
    rank: 2,
    title: "Your retry loop is lying to you",
    startTime: "21:37",
    durationSec: 55,
    topic: "Agent reliability",
    speakers: "Devon Okafor",
    transcriptExcerpt:
      "“Your retry loop retries three times and calls it resilience. It’s just an confident way to fail slower.”",
    whyThisClip: [
      "Names a mistake most teams make weekly — high save/share intent.",
      "Devon's sharpest line; guest clips often outperform host clips.",
      "Complete arc: mistake → mechanism → fix rule.",
    ],
    hookType: "Contrarian",
    expectedRetention: 69,
    selectedHookId: "c2-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 7,
    audio: { before: { noiseFloorDb: -41, loudnessLufs: -20 }, after: { noiseFloorDb: -56, loudnessLufs: -14 } },
    hooks: [
      { id: "c2-a", label: "A", text: "Your retry loop is lying to you.", reason: "Accusation hook — direct address stops the scroll.", predictedScore: 88 },
      { id: "c2-b", label: "B", text: "Retries aren’t resilience. They’re failing slower.", reason: "Devon's exact wording; quotable on its own.", predictedScore: 82 },
      { id: "c2-c", label: "C", text: "We paged ourselves at 3am because of a retry loop.", reason: "Story open with a concrete cost.", predictedScore: 73 },
    ],
  },
  {
    id: "clip-3",
    rank: 3,
    title: "The 4-minute eval harness",
    startTime: "07:52",
    durationSec: 48,
    topic: "Evals",
    speakers: "Devon Okafor",
    transcriptExcerpt:
      "“Every eval we run takes four minutes, top to bottom. If yours takes longer, nobody runs it — and then you’re shipping on vibes.”",
    whyThisClip: [
      "Specific number in the first line — credible and save-worthy.",
      "Tutorial-grade value: viewers can act on it today.",
      "Short runtime suits repeat loops back to the start.",
    ],
    hookType: "Number / result",
    expectedRetention: 66,
    selectedHookId: "c3-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 11,
    audio: { before: { noiseFloorDb: -36, loudnessLufs: -18 }, after: { noiseFloorDb: -52, loudnessLufs: -14 } },
    hooks: [
      { id: "c3-a", label: "A", text: "Our full eval run takes four minutes.", reason: "Number hook; sets up the how in seconds.", predictedScore: 89 },
      { id: "c3-b", label: "B", text: "If your eval takes an hour, nobody runs it.", reason: "Pain-first framing for busy teams.", predictedScore: 80 },
      { id: "c3-c", label: "C", text: "Shipping on vibes is a choice. We stopped.", reason: "Playful closer; weaker without the number.", predictedScore: 71 },
    ],
  },
  {
    id: "clip-4",
    rank: 4,
    title: "Price the outcome, not the token",
    startTime: "33:10",
    durationSec: 37,
    topic: "Pricing",
    speakers: "Maya Chen",
    transcriptExcerpt:
      "“What if you charged for the resolved ticket instead of the tokens? Your customers don’t care about tokens. They care that the ticket closed.”",
    whyThisClip: [
      "Direct question open — the format viewers answer in comments.",
      "Pricing is your audience's most-asked topic (see clip comments pattern).",
      "Tight 37s runtime leaves room for a pinned follow-up angle.",
    ],
    hookType: "Question",
    expectedRetention: 63,
    selectedHookId: "c4-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 5,
    audio: { before: { noiseFloorDb: -39, loudnessLufs: -19 }, after: { noiseFloorDb: -55, loudnessLufs: -14 } },
    hooks: [
      { id: "c4-a", label: "A", text: "What if you charged for the ticket, not the tokens?", reason: "Maya's actual question, asked to camera.", predictedScore: 85 },
      { id: "c4-b", label: "B", text: "Nobody cares about your token bill.", reason: "Blunt claim; invites argument (and comments).", predictedScore: 79 },
      { id: "c4-c", label: "C", text: "We repriced everything around outcomes.", reason: "Result-first; curiosity gap until second line.", predictedScore: 72 },
    ],
  },
  {
    id: "clip-5",
    rank: 5,
    title: "The intro music we almost shipped",
    startTime: "00:48",
    durationSec: 33,
    topic: "Production",
    speakers: "Maya Chen",
    transcriptExcerpt:
      "“Our old intro track got claimed on clip three. Three. So now every sting we use is licensed before it ever touches the timeline.”",
    whyThisClip: [
      "Honest production story — builds trust with improving retention.",
      "Contains the episode's intro sting under dialogue (see Safety Check).",
      "Short, warm, and distinct from the technical clips around it.",
    ],
    hookType: "Story open",
    expectedRetention: 59,
    selectedHookId: "c5-a",
    status: "pending",
    musicRisk: true,
    musicRiskNote:
      "Music detected under the first line — the episode intro sting. It may be unlicensed for reuse in clips. Hukora flags risks; it cannot guarantee a clip is claim-free. Platforms run their own checks at upload. Consider muting the sting or replacing it before posting.",
    posterSeed: 13,
    audio: { before: { noiseFloorDb: -34, loudnessLufs: -17 }, after: { noiseFloorDb: -50, loudnessLufs: -14 } },
    hooks: [
      { id: "c5-a", label: "A", text: "Our intro track got claimed on clip three.", reason: "Confession open — instantly specific.", predictedScore: 83 },
      { id: "c5-b", label: "B", text: "Three clips in, our own music got flagged.", reason: "Same fact, punchier rhythm.", predictedScore: 81 },
      { id: "c5-c", label: "C", text: "We almost shipped music we didn’t own.", reason: "Risk framing; slightly more abstract.", predictedScore: 74 },
    ],
  },
  {
    id: "clip-6",
    rank: 6,
    title: "Logs are the product",
    startTime: "27:26",
    durationSec: 51,
    topic: "Observability",
    speakers: "Devon Okafor",
    transcriptExcerpt:
      "“The model is a black box. The log line isn’t. Fix your logging and half your ‘AI problems’ become ordinary bugs you already know how to fix.”",
    whyThisClip: [
      "Reframing claim with an immediate practical payoff.",
      "Calm delivery mid-clip; hook variant A front-loads it.",
      "Strong save intent with engineering audiences.",
    ],
    hookType: "Bold claim",
    expectedRetention: 56,
    selectedHookId: "c6-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 17,
    audio: { before: { noiseFloorDb: -40, loudnessLufs: -19 }, after: { noiseFloorDb: -54, loudnessLufs: -14 } },
    hooks: [
      { id: "c6-a", label: "A", text: "Logs are the product. The model is a black box.", reason: "Devon's thesis in one breath.", predictedScore: 86 },
      { id: "c6-b", label: "B", text: "Half your ‘AI problems’ are ordinary bugs.", reason: "Demystifying claim; invites disagreement.", predictedScore: 78 },
      { id: "c6-c", label: "C", text: "Fix one log line, fix half the incidents.", reason: "Concrete instruction as the hook.", predictedScore: 75 },
    ],
  },
  {
    id: "clip-7",
    rank: 7,
    title: "What breaks first at 10,000 users",
    startTime: "39:03",
    durationSec: 44,
    topic: "Scaling",
    speakers: "Devon Okafor",
    transcriptExcerpt:
      "“At ten thousand users it won’t be the model that breaks. It’ll be the boring queue you never looked at because the demo was fast.”",
    whyThisClip: [
      "Scale anxiety hook — highly relevant to this audience.",
      "Answer is counter-intuitive, rewarding full watches.",
      "Natural paired post with Clip 2 (reliability theme).",
    ],
    hookType: "Mistake warning",
    expectedRetention: 53,
    selectedHookId: "c7-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 19,
    audio: { before: { noiseFloorDb: -37, loudnessLufs: -18 }, after: { noiseFloorDb: -53, loudnessLufs: -14 } },
    hooks: [
      { id: "c7-a", label: "A", text: "At 10,000 users, the model won’t break first.", reason: "Scale number + negation — strong open.", predictedScore: 87 },
      { id: "c7-b", label: "B", text: "It’s the boring queue that breaks.", reason: "Payoff line moved first; less setup.", predictedScore: 80 },
      { id: "c7-c", label: "C", text: "The demo was fast. Production wasn’t.", reason: "Parallel structure; slightly longer.", predictedScore: 73 },
    ],
  },
  {
    id: "clip-8",
    rank: 8,
    title: "Hire for judgement, not prompts",
    startTime: "41:48",
    durationSec: 39,
    topic: "Hiring",
    speakers: "Maya Chen",
    transcriptExcerpt:
      "“I’ll take the engineer with good judgement and no prompt tricks over the prompt wizard who can’t debug. Every single time.”",
    whyThisClip: [
      "Closes the pack with a values clip — good for weekend posting.",
      "Maya's most direct delivery in the episode.",
      "Debate-friendly; likely comment volume driver.",
    ],
    hookType: "Question",
    expectedRetention: 50,
    selectedHookId: "c8-a",
    status: "pending",
    musicRisk: false,
    posterSeed: 23,
    audio: { before: { noiseFloorDb: -39, loudnessLufs: -20 }, after: { noiseFloorDb: -55, loudnessLufs: -14 } },
    hooks: [
      { id: "c8-a", label: "A", text: "Hire for judgement, not prompt tricks.", reason: "Maya's thesis verbatim — thesis-first.", predictedScore: 84 },
      { id: "c8-b", label: "B", text: "The prompt wizard who can’t debug? Pass.", reason: "Character sketch; sparks team debates.", predictedScore: 79 },
      { id: "c8-c", label: "C", text: "What do you hire for when AI writes the code?", reason: "Question format; invites hiring managers in.", predictedScore: 76 },
    ],
  },
];

export interface WeekResult {
  clipId: string;
  actualRetention: number; // % — sample "actual" first-week results for the demo
}

/** Sample week results shown in "Predicted vs actual". Clip 3 is the deliberate miss. */
export const SAMPLE_RESULTS: WeekResult[] = [
  { clipId: "clip-1", actualRetention: 74 },
  { clipId: "clip-2", actualRetention: 71 },
  { clipId: "clip-3", actualRetention: 57 },
  { clipId: "clip-4", actualRetention: 65 },
  { clipId: "clip-5", actualRetention: 61 },
  { clipId: "clip-6", actualRetention: 54 },
  { clipId: "clip-7", actualRetention: 55 },
  { clipId: "clip-8", actualRetention: 48 },
];

export const PROCESSING_STEPS = [
  "Cleaning audio",
  "Finding clips",
  "Writing hooks",
  "Safety check",
] as const;

/* ================= Phase 2 — app shell sample datasets ================= */

export const PROJECT_EP23: Project = {
  id: "proj-quiet-migration-23",
  title: "The Quiet Migration",
  episode: "Ep. 23 — Leaving the Monolith",
  guest: "with Priya Nair, platform lead",
  durationMin: 52,
  format: "Two-person podcast",
  sourceLabel: "Sample data",
};

export const PROJECT_EP25: Project = {
  id: "proj-pricing-ai-25",
  title: "Pricing AI in Public",
  episode: "Ep. 25 — The Pricing Teardown",
  guest: "with Sam Whitfield, founder",
  durationMin: 41,
  format: "Two-person podcast",
  sourceLabel: "Sample data",
};

export const PROJECTS: Project[] = [SAMPLE_PROJECT, PROJECT_EP23, PROJECT_EP25];

interface ClipSpec {
  title: string;
  startTime: string;
  durationSec: number;
  topic: string;
  speakers: string;
  excerpt: string;
  why: string;
  hookType: string;
  expectedRetention: number;
  hookTexts: [string, string, string];
  musicRisk?: boolean;
  musicRiskNote?: string;
  posterSeed: number;
}

const HOOK_REASONS: [string, string, string] = [
  "Opens on the line itself — strongest phrasing, unedited.",
  "Same idea, sharper edge — good second option.",
  "Story-first framing; pays off a beat later.",
];

function buildClips(projectId: string, specs: ClipSpec[]): Clip[] {
  return specs.map((s, i) => ({
    id: `${projectId}-clip-${i + 1}`,
    rank: i + 1,
    title: s.title,
    startTime: s.startTime,
    durationSec: s.durationSec,
    topic: s.topic,
    speakers: s.speakers,
    transcriptExcerpt: s.excerpt,
    whyThisClip: [
      s.why,
      `Self-contained moment — the payoff lands inside ${s.durationSec} seconds.`,
      "Cut clean at natural breaths; captions sit in safe zones.",
    ],
    hookType: s.hookType,
    expectedRetention: s.expectedRetention,
    selectedHookId: `${projectId}-clip-${i + 1}-a`,
    status: "pending",
    musicRisk: !!s.musicRisk,
    ...(s.musicRiskNote ? { musicRiskNote: s.musicRiskNote } : {}),
    posterSeed: s.posterSeed,
    audio: {
      before: { noiseFloorDb: -38 - (i % 4), loudnessLufs: -19 },
      after: { noiseFloorDb: -54, loudnessLufs: -14 },
    },
    hooks: s.hookTexts.map((text, j) => ({
      id: `${projectId}-clip-${i + 1}-${"abc"[j]}`,
      label: "ABC"[j] as "A" | "B" | "C",
      text,
      reason: HOOK_REASONS[j],
      predictedScore: Math.max(62, Math.min(93, s.expectedRetention + 20 - j * 8)),
    })),
  }));
}

const EP23_CLIPS: Clip[] = buildClips(PROJECT_EP23.id, [
  {
    title: "Delete the deploy button",
    startTime: "03:12", durationSec: 41, topic: "Deployments", speakers: "Priya Nair",
    excerpt: "“Nobody should be able to deploy from their laptop. The button is the bug — remove it and half your incidents retire with it.”",
    why: "Opens on a provocation every platform team has felt.",
    hookType: "Bold claim", expectedRetention: 70, posterSeed: 29,
    hookTexts: ["Delete the deploy button. Half your incidents retire with it.", "Nobody should deploy from a laptop.", "We removed the button. Incidents dropped by Friday."],
  },
  {
    title: "Your monolith isn't slow — your queries are",
    startTime: "09:40", durationSec: 52, topic: "Databases", speakers: "Priya Nair",
    excerpt: "“People blame the monolith for latency that comes from one unindexed query. The architecture is innocent; the query plan is guilty.”",
    why: "Contrarian reframe with a concrete debugging payoff.",
    hookType: "Contrarian", expectedRetention: 67, posterSeed: 31,
    hookTexts: ["Your monolith isn't slow. Your queries are.", "The monolith is innocent. The query plan is guilty.", "One unindexed query caused 90% of our latency."],
  },
  {
    title: "The migration nobody noticed",
    startTime: "16:05", durationSec: 47, topic: "Migration", speakers: "Maya Chen",
    excerpt: "“We moved forty services over a quarter and nobody noticed — because we shipped the seams first and the rewrites second.”",
    why: "Story shape viewers can borrow for their own migrations.",
    hookType: "Story open", expectedRetention: 64, posterSeed: 37,
    hookTexts: ["We migrated forty services. Nobody noticed.", "Ship the seams first, rewrites second.", "Forty services, zero downtime, zero drama."],
  },
  {
    title: "What does a rollback actually cost?",
    startTime: "24:31", durationSec: 38, topic: "Incidents", speakers: "Priya Nair",
    excerpt: "“Everyone budgets for the deploy. Nobody budgets for the rollback — which is the deploy you actually run when it matters.”",
    why: "Question open that gets engineers doing the maths in replies.",
    hookType: "Question", expectedRetention: 60, posterSeed: 41,
    hookTexts: ["What does a rollback actually cost?", "You budgeted for the deploy, not the rollback.", "The rollback is the deploy you run at 3am."],
  },
  {
    title: "Observability is a habit, not a purchase",
    startTime: "31:58", durationSec: 49, topic: "Observability", speakers: "Maya Chen",
    excerpt: "“We bought three observability tools before we wrote one useful dashboard. The habit was the missing technology.”",
    why: "Quiet claim that lands with senior engineers.",
    hookType: "Bold claim", expectedRetention: 57, posterSeed: 43,
    hookTexts: ["Observability is a habit, not a purchase.", "We bought three tools before one useful dashboard.", "The habit was the missing technology."],
  },
  {
    title: "Hire the person who reads logs at midnight",
    startTime: "44:20", durationSec: 44, topic: "Hiring", speakers: "Priya Nair",
    excerpt: "“Give me the engineer who reads logs at midnight over the one with ten certifications. Curiosity pages better than credentials.”",
    why: "Values closer — debate-friendly and warm.",
    hookType: "Question", expectedRetention: 53, posterSeed: 47,
    hookTexts: ["Curiosity pages better than credentials.", "Hire the person who reads logs at midnight.", "Ten certifications vs one curious engineer."],
  },
]);

const EP25_CLIPS: Clip[] = buildClips(PROJECT_EP25.id, [
  {
    title: "Nobody reads your pricing page",
    startTime: "02:18", durationSec: 39, topic: "Pricing pages", speakers: "Sam Whitfield",
    excerpt: "“Nobody reads your pricing page. They scan it for the number that scares them least — design for the scan, not the read.”",
    why: "Opens with a behaviour claim founders recognise instantly.",
    hookType: "Bold claim", expectedRetention: 71, posterSeed: 53,
    hookTexts: ["Nobody reads your pricing page.", "Design for the scan, not the read.", "They're looking for the least scary number."],
  },
  {
    title: "Tokens are a cost, not a price",
    startTime: "08:44", durationSec: 45, topic: "Unit economics", speakers: "Sam Whitfield",
    excerpt: "“Tokens are your cost, not your customer's price. If your pricing page leads with tokens, you've published your grocery list.”",
    why: "Reframe with a memorable grocery-list metaphor.",
    hookType: "Contrarian", expectedRetention: 68, posterSeed: 59,
    hookTexts: ["Tokens are your cost, not their price.", "You've published your grocery list.", "Stop pricing by the token."],
  },
  {
    title: "The $0 tier is a positioning decision",
    startTime: "14:27", durationSec: 42, topic: "Freemium", speakers: "Maya Chen",
    excerpt: "“Free isn't generous or greedy — it's a positioning decision. Ours exists so the middle tier has something to be the middle of.”",
    why: "Counter-intuitive freemium take from a founder who ran it.",
    hookType: "Mistake warning", expectedRetention: 65, posterSeed: 61,
    hookTexts: ["Free is a positioning decision.", "The $0 tier exists to anchor the middle.", "We priced free to make $19 look obvious."],
  },
  {
    title: "Your competitor's price is a gift",
    startTime: "21:09", durationSec: 36, topic: "Competition", speakers: "Sam Whitfield",
    excerpt: "“When your competitor publishes pricing, they've done your market research in public. Thank them, then undercut the confusion, not the price.”",
    why: "Direct energy; invites founders to share their own undercut stories.",
    hookType: "Question", expectedRetention: 62, posterSeed: 67,
    hookTexts: ["Your competitor's price is a gift.", "Undercut the confusion, not the price.", "They did your market research in public."],
  },
  {
    title: "The jingle nobody licensed",
    startTime: "00:52", durationSec: 34, topic: "Production", speakers: "Maya Chen",
    excerpt: "“Our podcast jingle was four seconds of someone else's song. Four seconds — long enough for a claim, short enough to miss in review.”",
    why: "Confession story; also carries the episode's unlicensed sting (see Safety Check).",
    hookType: "Story open", expectedRetention: 58, posterSeed: 71,
    musicRisk: true,
    musicRiskNote:
      "Music detected under the opening line — the show jingle appears to be an unlicensed excerpt. Hukora flags risks; it cannot guarantee a clip is claim-free. Platforms run their own checks at upload. Consider replacing the jingle before posting.",
    hookTexts: ["Our jingle was someone else's song.", "Four seconds. Long enough for a claim.", "We almost shipped music we didn't own."],
  },
  {
    title: "Discounts are interest payments",
    startTime: "33:47", durationSec: 40, topic: "Discounting", speakers: "Sam Whitfield",
    excerpt: "“Every discount is an interest payment on pricing you didn't believe in. Fix the belief, not the invoice line.”",
    why: "Closer with a quotable money metaphor.",
    hookType: "Bold claim", expectedRetention: 55, posterSeed: 73,
    hookTexts: ["Discounts are interest payments.", "Fix the belief, not the invoice.", "Every discount says: we didn't believe our price."],
  },
]);

export const CLIPS_BY_PROJECT: Record<string, Clip[]> = {
  [SAMPLE_PROJECT.id]: SAMPLE_CLIPS,
  [PROJECT_EP23.id]: EP23_CLIPS,
  [PROJECT_EP25.id]: EP25_CLIPS,
};

export type ProjectWorkflow = "Reviewing" | "Scheduled" | "Learning";

export interface ProjectSummary {
  project: Project;
  clipCount: number;
  reviewedCount: number;
  workflow: ProjectWorkflow;
  updatedLabel: string;
  hasRiskFlag: boolean;
  topClipTitle: string;
  firstClipId: string;
}

export const SAMPLE_PROJECT_SUMMARIES: ProjectSummary[] = [
  {
    project: SAMPLE_PROJECT, clipCount: 8, reviewedCount: 0, workflow: "Reviewing",
    updatedLabel: "Today", hasRiskFlag: true, topClipTitle: "The deploy is the demo", firstClipId: "clip-1",
  },
  {
    project: PROJECT_EP23, clipCount: 6, reviewedCount: 6, workflow: "Learning",
    updatedLabel: "Last week", hasRiskFlag: false, topClipTitle: "Delete the deploy button",
    firstClipId: `${PROJECT_EP23.id}-clip-1`,
  },
  {
    project: PROJECT_EP25, clipCount: 6, reviewedCount: 2, workflow: "Scheduled",
    updatedLabel: "Yesterday", hasRiskFlag: true, topClipTitle: "Nobody reads your pricing page",
    firstClipId: `${PROJECT_EP25.id}-clip-1`,
  },
];

/* ---------- Learn ---------- */

export const WEEKLY_ERROR_TREND = [
  { episode: "Ep. 22", avgError: 5.1 },
  { episode: "Ep. 23", avgError: 3.8 },
  { episode: "Ep. 24", avgError: 2.9 },
] as const;

export const LEARN_INSIGHTS: string[] = [
  "Number/result hooks over-promise with cold audiences — Clip 03 missed by 9 points. Rank that style one place lower until one beats its prediction.",
  "The contrarian opener beat its prediction (Clip 02, +2). Promote the style next week — always in the speaker's own words.",
  "The story-open clip retained well despite its music flag (+2) — keep the format, fix the sting before posting.",
  "Host-delivered clips were predicted more accurately (avg miss 2.0 pts) than guest clips (3.8). Widen the uncertainty band on guest openings.",
];

/* ---------- Done-For-You queue ---------- */

export type DfyItemStatus = "awaiting" | "approved" | "changes";

export interface DfyClipItem {
  id: string;
  title: string;
  hookText: string;
  durationSec: number;
  expectedRetention: number;
  speaker: string;
  status: DfyItemStatus;
  risk?: string;
}

export interface DfyClient {
  id: string;
  name: string;
  show: string;
  episode: string;
  cadence: string;
  dueLabel: string;
  items: DfyClipItem[];
}

export const SAMPLE_DFY_CLIENTS: DfyClient[] = [
  {
    id: "dfy-northbeam",
    name: "Northbeam Studio",
    show: "Dev Tools Weekly",
    episode: "Ep. 112 — Local-first AI",
    cadence: "Weekly",
    dueLabel: "Due Thu",
    items: [
      { id: "dfy-n1", title: "Local-first is a pricing superpower", hookText: "Local-first is a pricing superpower.", durationSec: 44, expectedRetention: 68, speaker: "Ruth Adeyemi", status: "awaiting" },
      { id: "dfy-n2", title: "Your sync engine is a diary", hookText: "Your sync engine is just a diary with timestamps.", durationSec: 39, expectedRetention: 64, speaker: "Tomás Rivera", status: "awaiting" },
      { id: "dfy-n3", title: "The offline demo that sold the room", hookText: "The wifi died. The demo didn't.", durationSec: 47, expectedRetention: 61, speaker: "Ruth Adeyemi", status: "approved" },
      { id: "dfy-n4", title: "Merge conflicts are product feedback", hookText: "Merge conflicts are product feedback.", durationSec: 36, expectedRetention: 57, speaker: "Tomás Rivera", status: "changes", risk: "Client asked for a different opening line" },
    ],
  },
  {
    id: "dfy-fieldnotes",
    name: "Fieldnotes Media",
    show: "Launch Notes",
    episode: "Ep. 38 — Pricing the beta",
    cadence: "Every two weeks",
    dueLabel: "Due Tue",
    items: [
      { id: "dfy-f1", title: "Beta pricing is a promise", hookText: "Your beta price is a promise, not a discount.", durationSec: 41, expectedRetention: 66, speaker: "June Park", status: "awaiting" },
      { id: "dfy-f2", title: "The waitlist wrote our roadmap", hookText: "The waitlist wrote our roadmap.", durationSec: 35, expectedRetention: 60, speaker: "June Park", status: "awaiting", risk: "Intro sting under first line — flagged, licensed replacement pending" },
      { id: "dfy-f3", title: "Charging before you're ready", hookText: "We charged before we felt ready. Sales started anyway.", durationSec: 43, expectedRetention: 58, speaker: "Omar Haddad", status: "approved" },
    ],
  },
];

/* ---------- Settings / quota ---------- */

export interface WorkspaceSettings {
  workspaceName: string;
  planName: string;
  planPrice: string;
  videosUsed: number;
  videosLimit: number;
  minutesUsed: number;
  minutesLimit: number;
  maxVideoMinutes: number;
  resetsOn: string;
  autoSafetyCheck: boolean;
  burnCaptions: boolean;
  weeklyReportEmail: boolean;
  captionStyle: string;
}

export const SAMPLE_SETTINGS: WorkspaceSettings = {
  workspaceName: "Shipping Small",
  planName: "Creator",
  planPrice: "$19/month",
  videosUsed: 3,
  videosLimit: 10,
  minutesUsed: 132,
  minutesLimit: 600,
  maxVideoMinutes: 120,
  resetsOn: "1 January",
  autoSafetyCheck: true,
  burnCaptions: true,
  weeklyReportEmail: false,
  captionStyle: "Bottom, word-by-word",
};
