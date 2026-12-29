#!/usr/bin/env python3
"""Generate Hukora PRD (.docx)."""
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

doc = Document()

# ---------- base styles ----------
style = doc.styles["Normal"]
style.font.name = "Calibri"
style.font.size = Pt(10.5)
style.paragraph_format.space_after = Pt(6)
style.paragraph_format.line_spacing = 1.12

for i, (sz, before) in enumerate([(20, 18), (15, 14), (12, 10)], start=1):
    hs = doc.styles[f"Heading {i}"]
    hs.font.name = "Calibri"
    hs.font.size = Pt(sz)
    hs.font.color.rgb = RGBColor(0x13, 0x13, 0x15)
    hs.paragraph_format.space_before = Pt(before)
    hs.paragraph_format.space_after = Pt(5)

def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hexcolor)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)

def H(text, level=1):
    return doc.add_heading(text, level=level)

def P(text, bold_prefix=None, italic=False):
    p = doc.add_paragraph()
    if bold_prefix:
        r = p.add_run(bold_prefix)
        r.bold = True
    r = p.add_run(text)
    r.italic = italic
    return p

def bullets(items):
    for it in items:
        if isinstance(it, tuple):
            p = doc.add_paragraph(style="List Bullet")
            r = p.add_run(it[0]); r.bold = True
            p.add_run(it[1])
        else:
            doc.add_paragraph(it, style="List Bullet")

def numbered(items):
    for it in items:
        if isinstance(it, tuple):
            p = doc.add_paragraph(style="List Number")
            r = p.add_run(it[0]); r.bold = True
            p.add_run(it[1])
        else:
            doc.add_paragraph(it, style="List Number")

def table(headers, rows, widths=None, fontsize=9.5):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        r = hdr[i].paragraphs[0].add_run(h)
        r.bold = True
        r.font.size = Pt(fontsize)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(hdr[i], "131315")
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            r = cells[i].paragraphs[0].add_run(str(v))
            r.font.size = Pt(fontsize)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Inches(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t

# ============================================================
# COVER
# ============================================================
for _ in range(3):
    doc.add_paragraph()
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("HUKORA"); r.font.size = Pt(44); r.bold = True
r.font.color.rgb = RGBColor(0x13, 0x13, 0x15)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("One long video. A week of Shorts that learn."); r.font.size = Pt(16); r.italic = True
r.font.color.rgb = RGBColor(0xFF, 0x3B, 0x1F)
for _ in range(2):
    doc.add_paragraph()
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("PRODUCT REQUIREMENTS DOCUMENT"); r.font.size = Pt(22); r.bold = True

table(["Field", "Detail"], [
    ["Product", "Hukora (hukora.app) — AI clipping with a learning loop"],
    ["Version", "1.0 — Draft for review"],
    ["Date", "24 December 2026"],
    ["Owner", "Founder / Product"],
    ["Status", "Pre-build. V1 prototype scope defined; validation via Done-For-You clients first."],
    ["Brand assets", "R1 wordmark + A Play-O tile; Styleguide v1.0; asset pack (SVG/PNG/favicon/watermark)"],
], widths=[1.6, 4.9])

H("Contents", 1)
for line in [
    "1. Executive summary", "2. Problem & opportunity", "3. Product vision, goals & non-goals",
    "4. Target users & personas", "5. Product principles", "6. Release plan (V1 → V3)",
    "7. Feature specifications", "8. Data model — the clip ledger (moat)", "9. AI/ML pipeline",
    "10. UX flows & information architecture", "11. Integrations & platform specs",
    "12. Pricing & packaging", "13. Metrics & success criteria", "14. Non-functional requirements",
    "15. Risks, compliance & mitigations", "16. Go-to-market & validation plan",
    "17. Open questions & decisions needed", "Appendix A: Platform export specs", "Appendix B: Glossary",
]:
    doc.add_paragraph(line)

# ============================================================
H("1. Executive summary")
P("Hukora turns one long video — a podcast, tutorial or webinar — into a week of ready-to-post vertical Shorts: moments found and ranked, reframed to 9:16, captioned, audio cleaned, hooks written in the speaker's own words, and format/music risks flagged before upload. Every clip carries a prediction (rank, hook type, expected retention), and Hukora compares that prediction against real results — views, retention curve, drop-off second, top comments. Those results improve the next week's clip and hook picks. That closed loop is the product.")
P("The market already has automatic clippers (OpusClip, CastLoop, ClipDone and others) that sell volume. Hukora sells accountability: proof over promises, with a human-reviewed Done-For-You (DFY) service first to validate willingness to pay and to build the per-channel results dataset competitors cannot copy.")
bullets([
    ("Pitch: ", "\"Upload one podcast. Get a week of Shorts, with hooks written, audio cleaned and risks flagged. Next week's picks learn from this week's results.\""),
    ("First niche: ", "AI & software podcasts, tutorials and webinars — content the founder can judge and can dogfood on their own channel."),
    ("First formats: ", "talking-head and two-person podcasts. Screen recordings follow in V1.5."),
    ("Revenue wedge: ", "Done-For-You at $300–500/month. Three clients ≈ $900/month — equivalent to ~47 self-serve Creator subscribers at $19/month."),
    ("Moat: ", "the clip ledger — per-clip transcript, hook, length, topic and measured results, accumulated from day one."),
])

H("2. Problem & opportunity")
P("Creators record hours of long-form content but face a manual, multi-hour workflow to turn it into Shorts: scrubbing footage, judging moments, reframing, captioning, writing hooks, checking specs. Existing AI clippers automate cutting but stop at export: they hand back a virality score and never check whether it was right. Creators get volume without learning, and repeat the same mistakes weekly.")
table(["Pain", "Evidence / consequence", "Hukora answer"], [
    ["Time cost", "Hours of scrubbing/editing per week per channel", "Ranked clip pack in minutes; DFY review in V1"],
    ["Unverifiable scores", "Tools predict virality; nobody audits predictions", "Prediction-vs-reality scorecard on every clip"],
    ["Slow hooks", "Clips open with slow intros; viewers leave in first seconds", "Hook Lab opens on strongest line, written in speaker's words"],
    ["Upload friction & risk", "Wrong length/format, loudness, music claims discovered after upload", "Pre-publish Safety Check as early warning (never a guarantee)"],
    ["No compounding learning", "Each week starts from zero; comments ignored", "Retention Coach + Comment Planner feed next recording"],
])
P("Opportunity: the autopilot segment is converging on volume features and price pressure. The unowned position is \"the clipper that learns and proves it\" for a defined, reachable niche — sold first as a service, then productised.")

H("3. Product vision, goals & non-goals")
H("3.1 Vision", 2)
P("To become the learning layer between long-form recording and short-form distribution: every creator's next clip and next episode measurably better than the last.")
H("3.2 Goals (12 months)", 2)
numbered([
    ("Validate willingness to pay: ", "3 paying DFY clients at $300/month before heavy product polish (V1 exit)."),
    ("Prove the loop works: ", "prediction-vs-reality scorecard live; measurable correlation between predicted and actual clip rank by V2."),
    ("Build the dataset moat: ", "complete clip ledger for every processed clip from day one, including manual/DFY runs."),
    ("Reach weekly habit: ", "majority of active workspaces processing at least one long video per week by end of V2."),
])
H("3.3 Non-goals", 2)
bullets([
    "Not a general-purpose video editor (no timeline NLE; exports go to editors if needed).",
    "No promise of virality, growth or copyright safety — Hukora promises speed, quality control and learning.",
    "No fully-automatic posting without approval in V1 (approval-first; autopilot only later, opt-in).",
    "No voice cloning at launch; if shipped (V3), verified-only, short approved fixes, launched last.",
    "No CTR prediction claims from CLIP/vision models — models critique/compare; real audience tests decide winners.",
])

H("4. Target users & personas")
table(["Persona", "Who they are", "Top jobs", "Willingness to pay"], [
    ["P1 — Niche podcaster (primary)", "AI/software podcast host, 30–120 min episodes, weekly cadence, small team or solo",
     "Turn episode into a week of Shorts without editing; learn what topics/hooks retain", "DFY $300/mo now; Growth $39/mo self-serve later"],
    ["P2 — Tutorial/webinar creator", "Records screen + talking-head tutorials; repurposes into Shorts/Reels",
     "Extract standalone answers; keep code/UI legible in 9:16", "Creator $19/mo; DFY for launches"],
    ["P3 — DFY client (agency-served)", "P1/P2 who outsources: sends link, approves clips, posts", "Done-for-you weekly pack + scorecard", "$300–500/mo — beachhead revenue"],
    ["P4 — Operator (internal)", "Founder/operator running DFY reviews in V1", "QA every clip, tune rankings, log outcomes", "Internal — builds dataset & rubric"],
], widths=[1.5, 1.9, 1.9, 1.2])
P("Anti-personas (V1): multi-hour streamers (Twitch VODs), sports/event footage (needs non-dialogue understanding), and brands needing team-scale workflows — all deferred.")

H("5. Product principles")
numbered([
    ("Proof over promises. ", "Show predictions next to outcomes; publish failures in our own channel content."),
    ("The speaker's own words. ", "Hooks and captions quote the transcript; never invent claims the speaker didn't make."),
    ("Approval before automation. ", "Humans approve clips/posts until trust (and data) justify more autonomy."),
    ("Early warning, never guarantee. ", "Safety Check flags risk; YouTube/platform checks still run at upload."),
    ("Data from day one. ", "If it isn't logged in the clip ledger, it didn't happen — every run, manual or automated."),
    ("Niche depth over breadth. ", "Win AI/software talking content before generalising."),
])

H("6. Release plan (V1 → V3)")
table(["Version", "Theme", "Includes", "Exit criteria (move on when)"], [
    ["V1 — Sell", "Prove people pay for clip packs + learning scorecard",
     "Ingestion (upload/YouTube link); Voice Clean (basic); transcript + diarization; Clip Studio (find/rank/reframe/caption); Hook Lab; Safety Check (length/format/loudness); DFY operator console; clip ledger; export pack",
     "3 paying DFY clients at ~$300/mo; prediction log running on 100% of clips"],
    ["V1.5", "Widen formats", "Screen-recording reframing; manual trim/re-rank in UI; posting via platform APIs (approval-first)",
     "Screen-recording clients retained; approval-to-post flow live"],
    ["V2 — Learn", "Close the loop", "Retention Coach (real retention curves, drop-off diagnosis); prediction-vs-reality scorecard v2; music-risk check (early warning); Title & Thumbnail Lab for the long video",
     "Customers return weekly; predicted-vs-actual rank correlation measurable & improving"],
    ["V3 — Expand", "Grow the moat", "Comment Planner (topics → next recording); explainer inserts (charts/diagrams/text); voice pickup (verified own voice, short approved fixes)",
     "Ship only on explicit user demand per feature"],
], widths=[0.9, 1.5, 2.5, 1.6], fontsize=9)

H("7. Feature specifications")
P("Priority key: M = Must (V1), S = Should, C = Could, W = Won't (this release). Requirement IDs are stable for tracking.")

H("7.1 Ingestion & project setup", 2)
bullets([
    ("F1.1 (M) ", "Create workspace + project from direct upload (MP4/MOV/WebM/audio) or YouTube/Vimeo URL import."),
    ("F1.2 (M) ", "Probe media: duration, resolution, audio channels; enforce plan length caps ( cost control)."),
    ("F1.3 (M) ", "Select format profile at intake: talking-head / two-person / screen recording — drives reframing strategy."),
    ("F1.4 (S) ", "RSS/podcast feed connect for recurring episodes (V2). auto-ingest new episodes."),
])
P("Acceptance: a 60-minute 1080p podcast URL ingests, probes and queues without manual transcoding by the user; over-cap files blocked with upgrade path shown.")

H("7.2 Voice Clean (basic, V1)", 2)
bullets([
    ("F2.1 (M) ", "Noise reduction + hum/noise-floor cleanup on extracted audio, applied to renders."),
    ("F2.2 (M) ", "Loudness normalisation to platform-safe targets (e.g. −14 LUFS stereo, true-peak ≤ −1 dBTP), per-speaker level balancing for two-person recordings."),
    ("F2.3 (S) ", "Remove long silences/dead air inside clips (with transcript-aware boundaries); filler-word trim is review-assisted, not silent."),
    ("F2.4 (C) ", "Dereverberation / bandwidth extension — V2 if quality demos warrant."),
])
P("Acceptance: A/B loudness and noise-floor measurements logged per render; no clipping; dialogue intelligibility not degraded on test set.")

H("7.3 Transcript & diarization", 2)
bullets([
    ("F3.1 (M) ", "Word-level timestamped transcript (Whisper-class ASR), language detection (EN default; others best-effort)."),
    ("F3.2 (M) ", "Speaker diarization with editable speaker labels (Host/Guest), persisted per segment."),
    ("F3.3 (M) ", "Transcript is the editing surface: clicking a line seeks; clip boundaries snap to sentence/turn boundaries."),
    ("F3.4 (S) ", "Low-confidence words flagged; user correction propagates to captions."),
])

H("7.4 Clip Studio — core (V1)", 2)
P("Finds the best moments, ranks them, reframes to vertical, burns styled captions, and explains every pick.")
bullets([
    ("F4.1 (M) Moment finding: ", "candidate spans from transcript + audio energy + visual cues; target clip length band 15–90s (default 25–55s), complete thought (question→answer or claim→evidence→payoff)."),
    ("F4.2 (M) Ranking score (explainable): ", "weighted rubric — hook strength, standalone comprehension, information density/novelty, emotional energy, completeness, topic diversity across the pack. Every score shows its top contributing reasons (no black-box \"virality score\")."),
    ("F4.3 (M) Pack generation: ", "suggest N clips per video by plan (e.g. 7–12), de-duplicated by topic and time overlap, ordered by predicted rank with a posting-sequence suggestion (Mon–Sun)."),
    ("F4.4 (M) Reframing: ", "9:16 1080×1920. Talking-head: face-tracked crop. Two-person: speaker-aware split/switch. Screen: blur-fill or smart crop preserving UI legibility (full in V1.5)."),
    ("F4.5 (M) Captions: ", "word-by-word highlight captions burned in (2–3 house styles), plus exportable .srt. Captions avoid platform UI safe-zones (top/bottom/right rails)."),
    ("F4.6 (M) Human control: ", "adjust in/out points ±seconds, re-rank, drop/regenerate clips; every edit logged to the ledger (operator edits in DFY are training gold)."),
    ("F4.7 (S) Zoom punch-ins & dead-air cuts ", "applied conservatively; fully reversible per clip."),
])
P("Acceptance: given a 60-min two-person podcast, system returns ≥7 non-overlapping clips with captions, reasons per clip, and correct 9:16 exports. DFY operator can approve a full week pack in <10 minutes.")

H("7.5 Hook Lab (V1)", 2)
bullets([
    ("F5.1 (M) ", "Per clip, generate 3 hook variants sourced from the clip's own transcript lines (strongest sentence first), optionally re-ordered to open on the hook then cut back."),
    ("F5.2 (M) ", "Hook types tagged: bold claim, contrarian, question, number/result, story open, mistake warning. Diversity enforced within a pack."),
    ("F5.3 (M) ", "Predicted hook score per variant with reason (mirrors rubric factors); default selection = highest predicted, always user-overridable."),
    ("F5.4 (S) ", "Title/caption/hashtag drafts per platform (V1 basic; full Title Lab in V2)."),
    ("F5.5 (C) ", "A/B hook testing across re-uploads or platform variants in V2+; outcomes fed back to rubric weights per channel."),
])
P("Acceptance: hook text is verbatim-or-lightly-trimmed from transcript (auditable against timestamps); no invented claims.")

H("7.6 Safety Check (V1 basic)", 2)
bullets([
    ("F6.1 (M) Format/length validation ", "per platform (YouTube Shorts ≤3 min & 9:16; TikTok/Reels limits), resolution, loudness/true-peak, caption presence, safe-zone violations."),
    ("F6.2 (M) Content flags (early warning): ", "profanity/adult terms, potential policy-sensitive phrases, loud music-under-dialogue segments — surfaced as warnings with timestamps."),
    ("F6.3 (S/V2) Music-risk check: ", "detect music presence + match against platform claim databases where available. Labelled strictly \"early warning — platforms run their own checks at upload.\""),
    ("F6.4 (M) ", "A plain-language report per clip: PASS / REVIEW / FIX with reasons; blocked exports only for hard format errors."),
])
P("Positioning rule (from brand voice): Safety Check is an early warning, never a guarantee of copyright clearance or monetisation.")

H("7.7 Prediction-vs-Reality Scorecard (V1 log, V2 full)", 2)
bullets([
    ("F7.1 (M) ", "At pack creation, log per clip: predicted rank/score, hook used + type, length, topic tags, framing mode, transcript excerpt."),
    ("F7.2 (M) ", "On results import (manual entry in DFY V1; API in V2): views, avg view duration, retention %, likes/comments/shares, subscribers gained where available."),
    ("F7.3 (V2) ", "Scorecard UI: predicted vs actual rank chart, calibration error per channel, \"what we got wrong and why\" auto-notes (e.g. hook type overrated)."),
    ("F7.4 (V2) ", "Per-channel rubric recalibration: weights adapt to that channel's audience history (never pooled across unrelated channels without consent)."),
])

H("7.8 Export, scheduling & posting", 2)
bullets([
    ("F8.1 (M) ", "Export pack: MP4s (9:16), .srt files, hook/title/caption sheet (CSV/docs), safety reports — one ZIP per week-plan."),
    ("F8.2 (S) ", "Approval-first posting to YouTube Shorts / TikTok / Instagram Reels via official APIs (platform app reviews required); watermarks on Free plan, removable on paid."),
    ("F8.3 (S) ", "Posting calendar: schedule the week's clips Mon–Sun with per-platform copy."),
    ("F8.4 (C) ", "Autopilot posting (opt-in only, after V2 trust metrics)."),
])
P("V1 note: DFY flow may export + manual post while API approvals pend; the ledger still captures results.")

H("7.9 Retention Coach (V2)", 2)
bullets([
    ("F9.1 (M) ", "Ingest per-clip retention curves (YouTube Analytics API; manual CSV fallback for TikTok/IG)."),
    ("F9.2 (M) ", "Drop-off detection: first-3-seconds loss %, largest decline points mapped to transcript lines."),
    ("F9.3 (M) ", "Diagnosis → action: e.g. \"drop at 0:04 — slow intro; Hook Lab variant B opens on the claim\"; one-click regenerate hook/clip start."),
    ("F9.4 (S) ", "Weekly coach digest: top retention drivers this week vs last, rubric weight changes applied."),
])

H("7.10 Title & Thumbnail Lab (V2, beside the flow)", 2)
bullets([
    ("F10.1 (S) ", "Long-video title variants + thumbnail concepts critiqued/scored by vision model for composition/legibility; real CTR tests pick winners (no CTR prediction claims)."),
    ("F10.2 (S) ", "Thumbnail safe-text and contrast checks; export sizes per platform."),
])
P("Rationale: Shorts are swiped, so hooks outrank thumbnails — hence V2, not V1.")

H("7.11 Comment Planner (V3)", 2)
bullets([
    ("F11.1 (S) ", "Ingest comments on long video + clips (YouTube first), cluster into topics, surface top questions with sample quotes + counts."),
    ("F11.2 (S) ", "Output: next-episode brief (topics ranked, gaps vs previous episodes), linkable to clip ledger topics."),
])

H("7.12 Explainer inserts (V3)", 2)
bullets([
    ("F12.1 (C) ", "Detect moments needing context (numbers, comparisons, named concepts) and propose inserted chart/diagram/text cards in house style; human-approved."),
    ("F12.2 (C) ", "Templates: stat card, comparison bar, definition card, timeline. Brand-consistent, export-safe."),
])

H("7.13 Voice pickup (V3, last)", 2)
bullets([
    ("F13.1 (C) ", "Short (<10s) repair of a flubbed word/phrase using only the user's verified, consented voice clone; every use requires explicit per-instance approval."),
    ("F13.2 (Gate) ", "Consent verification, audit log of every generated snippet, visible disclosure option, kill-switch. Ships last, only on demand, after legal review."),
])

H("8. Data model — the clip ledger (moat)")
P("Every clip — automated or DFY-manual — writes an immutable ledger record. Features get copied; results history does not. Minimum schema:")
table(["Entity", "Key fields"], [
    ["Workspace / User", "id, plan, niche, platform connections, consent flags"],
    ["SourceVideo", "id, workspace_id, source_url/file, duration, format_profile (talking-head/2-person/screen), language, created_at"],
    ["TranscriptSegment", "video_id, start, end, speaker, text, confidence"],
    ["Clip", "id, video_id, start, end, duration_s, topic_tags[], predicted_rank, predicted_score, score_reasons{}, framing_mode, hook_id (chosen), status (draft/approved/posted), created_by (ai/operator_id)"],
    ["HookVariant", "clip_id, text, source_segment_refs[], hook_type, predicted_score, chosen (bool)"],
    ["RenderJob", "clip_id, profile (platform), loudness_lufs, true_peak, captions_style, output_url, safety_report{}"],
    ["PlatformPost", "clip_id, platform, external_post_id, published_at, title/caption used, hook_variant_used"],
    ["PerformanceSnapshot", "post_id, captured_at, views, avg_view_duration_s, retention_pct, likes, comments_count, shares, subs_gained"],
    ["RetentionCurve", "post_id, points[{t_sec, pct_remaining}]"],
    ["CommentTopic (V3)", "video/post_id, topic_label, quote_samples[], mention_count, rank"],
    ["PredictionLog", "clip_id, rubric_version, weights{} — enables calibration analysis & recalibration"],
], widths=[1.9, 4.6], fontsize=9.5)
bullets([
    ("Principles: ", "append-only performance history (snapshots, never overwrite); rubric versioning on every prediction; operator edits logged as first-class training signal."),
    ("Privacy: ", "workspace-scoped isolation; lawful basis + consent for comment ingestion; deletion/export on request (GDPR / Nigeria NDPR); no training on a workspace's data for others without opt-in."),
    ("Retention: ", "source media retained per plan policy (default: 30 days post-export, then auto-delete; ledger + transcript retained)."),
])

H("9. AI/ML pipeline")
numbered([
    ("Ingest & probe ", "download/import, ffprobe media facts, extract audio (48kHz mono for ASR + stereo for render)."),
    ("Voice Clean ", "denoise/hum removal → loudness measurement → per-speaker gain balancing (pre-render)."),
    ("ASR + diarization ", "word timestamps + speaker turns; confidence flags; transcript corrections."),
    ("Candidate generation ", "sentence/turn segmentation → sliding candidate spans scored on: hook strength (first line ≤12 words carrying claim/question/number), completeness (standalone thought), information density, energy (audio RMS/prosody), novelty vs already-chosen clips, topic coverage."),
    ("Pack assembly ", "greedy set-selection: maximise total predicted quality subject to non-overlap, length diversity, topic diversity, weekday sequence optimisation."),
    ("Hook Lab ", "LLM selects/ranks opening lines strictly from span transcript (constrained prompting + source-span audit); tags hook type."),
    ("Render ", "ffmpeg pipeline: trim → reframe (face-track/split/blur-fill) → captions (ASS burn-in) → Voice Clean chain → loudness normalise → platform encode (1080×1920, H.264/AAC)."),
    ("Safety Check ", "spec validation + content/music heuristics → PASS/REVIEW/FIX report."),
    ("Learn (V2+) ", "import outcomes → calibration update per workspace → rubric weight adjustment → next pack. Everything versioned."),
])
P("Models: Whisper-class ASR; LLM for scoring/hook selection with structured rubric prompts; vision models for face detection/tracking and (V2) thumbnail critique only. No model may fabricate transcript text. All LLM outputs constrained to source spans with citation IDs.")

H("10. UX flows & information architecture")
H("Core creator flow", 2)
numbered([
    "Connect channel or paste episode link → choose format profile → process.",
    "Review week pack: ranked clip cards (video preview, captions, hook variants, score + reasons, safety badge).",
    "Approve/edit hooks, trim clips, reorder posting sequence.",
    "Export or schedule; watermark per plan.",
    "After posting: scorecard shows predicted vs actual; coach suggestions for next episode.",
])
H("DFY operator flow (V1 beachhead)", 2)
numbered([
    "Intake: client sends link; operator creates job, verifies format profile.",
    "Run pipeline → operator QA pass (fix boundaries, hooks, captions, safety flags) → client approval link.",
    "Deliver pack + scorecard; log client edits and posted URLs.",
])
H("Screens / IA", 2)
table(["Area", "Screens"], [
    ["Auth & onboarding", "Sign up, workspace setup, niche/format profile, platform connect"],
    ["Studio", "New project, processing status, week-pack board (ranked clips Mon–Sun)"],
    ["Clip editor (light)", "Preview, trim handles, hook variants, caption style, safety report"],
    ["Calendar", "Posting schedule per platform, approval queue"],
    ["Scorecard / Coach", "Predicted vs actual, retention curves, drop-off annotations, digests"],
    ["Library", "Past videos/clips, ledger history, search by topic/hook type"],
    ["Admin (DFY)", "Client queue, QA checklist, rubric version, cost/minute tracking"],
    ["Settings", "Plan & minutes balance, brand/caption style, integrations, data controls"],
], widths=[1.8, 4.7])

H("11. Integrations & platform specs")
table(["Integration", "Use", "Notes"], [
    ["YouTube Data + Analytics API", "Import by URL/channel; Shorts upload; retention/views/comments ingestion", "OAuth; quota management; app verification for public posting"],
    ["TikTok Content Posting API", "Reels-equivalent posting (V1.5)", "Approved-use review; draft-then-post pattern"],
    ["Instagram Graph API", "Reels posting/insights (V1.5+)", "Meta app review; professional account required"],
    ["Stripe (global) + Paystack (NG)", "Subscriptions & DFY billing", "Naira pricing optional later; USD default"],
    ["Object storage (S3-compatible)", "Source/render storage, signed URLs", "Lifecycle rules per plan retention"],
    ["Job queue + workers", "ASR, scoring, rendering at scale", "GPU workers for ASR/vision; CPU ffmpeg fleet"],
    ["Email (SES/Postmark-class)", "Pack-ready notifications, digests", "hello@hukora.app identity"],
], widths=[1.9, 2.3, 2.3], fontsize=9)
P("See Appendix A for per-platform export specifications enforced by Safety Check.")

H("12. Pricing & packaging")
table(["Plan", "Price", "Includes", "Guardrails"], [
    ["Free", "$0", "1 video/month, watermarked clips, basic captions, safety report", "Length cap 60 min; watermark; ledger still logged"],
    ["Creator", "$19/mo", "4 long videos/mo, Clip Studio + Hook Lab + Voice Clean + checks, exports, no watermark", "Per-video length cap (cost control); minute overages billed"],
    ["Growth", "$39/mo", "12 long videos/mo, + Retention Coach & packaging labs when live, posting APIs", "Priority processing; longer caps"],
    ["Done-For-You", "$300–500/mo", "Team runs Hukora + human review of every clip, weekly scorecard, posting support", "Limited seats (quality gate); defined turnaround SLA"],
], widths=[1.2, 0.9, 2.6, 1.8], fontsize=9.5)
P("Principle: cap video length and processing minutes on every plan — compute cost is the #1 margin risk. DFY math: 3 × $300 = $900/mo MRR vs ≈47 Creator subscribers for the same revenue.")

H("13. Metrics & success criteria")
table(["Stage", "Metric", "Target / gate"], [
    ["V1 exit", "Paying DFY clients", "3 at ~$300/mo"],
    ["V1 exit", "Activation: first week-pack delivered", "<24h DFY turnaround; <15 min for 60-min video self-serve"],
    ["V1 exit", "Clip approval rate (no major rework)", "≥70% of suggested clips approved as-is by operator/client"],
    ["V2 exit", "Weekly returning workspaces", "Majority weekly active; churn <5%/mo (DFY)"],
    ["V2 exit", "Prediction quality", "Spearman correlation predicted vs actual rank >0.4 per mature workspace; improving trend"],
    ["V2 exit", "Retention uplift", "Avg first-3s retention improves ≥10% after Coach-driven hook changes (cohort)"],
    ["All", "Unit economics", "Gross margin ≥70% self-serve at standard caps; DFY margin tracked per client"],
    ["All", "Ledger completeness", "100% of clips have prediction + outcome logged (manual entry acceptable in V1)"],
], widths=[1.1, 2.6, 2.8], fontsize=9.5)
P("North-star metric: weekly approved-clip retention performance — e.g. median avg-view-duration of posted clips per workspace, trending up. Vanity views alone are explicitly not the target.")

H("14. Non-functional requirements")
table(["Area", "Requirement"], [
    ["Performance", "60-min podcast: ingest→pack ≤15 min self-serve (queue p95); DFY pack ≤24h. Preview playback <2s to first frame."],
    ["Reliability", "Render jobs idempotent & resumable; failed jobs auto-retry with operator alert; no silent data loss."],
    ["Cost control", "Per-plan minute/length caps; ASR/render cost logged per job; alerts at 80% margin threshold."],
    ["Security & privacy", "Encryption in transit/at rest; signed media URLs; workspace isolation; NDPR/GDPR export & delete; consent-gated voice features."],
    ["Accessibility", "Captions on all exports; UI to WCAG 2.1 AA for core flows; caption positioning safe-zones checked."],
    ["Observability", "Per-job traces (ASR time, render time, cost), rubric version on predictions, audit log for operator actions & voice fixes."],
    ["Availability", "99.5% uptime target post-V1; status communication during processing delays."],
], widths=[1.5, 5.0], fontsize=9.5)

H("15. Risks, compliance & mitigations")
table(["Risk", "Impact", "Mitigation"], [
    ["Platform API approvals delayed (YT/TikTok/IG)", "Posting features slip", "V1 export-first + DFY manual post; start reviews early"],
    ["Copyright/music claims on clips", "Creator harm, churn, reputation", "Safety Check as early warning; recommend licensed/royalty-free audio; clear disclaimers"],
    ["ASR/diarization errors (accents, overlap)", "Bad boundaries/captions", "Confidence flags, editable transcript, DFY QA, snap-to-turn boundaries"],
    ["Compute cost blow-up", "Negative margins", "Length/minute caps, cost-per-job telemetry, spot/GPU scheduling"],
    ["Competitor price squeeze (autopilot tools)", "Self-serve commoditisation", "Position on accountability + niche + DFY; moat = outcomes data"],
    ["Voice-clone misuse (V3)", "Legal/ethical exposure", "Verified-only consent, short fixes, approval + audit log, ship last"],
    ["Data privacy complaints", "Regulator/trust risk", "NDPR/GDPR controls, retention defaults, workspace isolation, no cross-workspace training w/o opt-in"],
], widths=[1.9, 1.5, 3.1], fontsize=9.5)

H("16. Go-to-market & validation plan")
numbered([
    ("Dogfood (week 1–2): ", "record one long video about building Hukora; turn it into 8–12 Shorts with the V1 flow; publish results including failures; comments choose next episode. The channel is the demo."),
    ("DFY beachhead (month 1): ", "sign 3 AI/software podcasters at $300/mo; operator-reviewed packs; weekly scorecard call/report."),
    ("Proof assets: ", "publish prediction-vs-reality case studies (anonymised with permission) — the anti-\"virality score\" marketing."),
    ("Self-serve launch (post-V1 exit): ", "Creator/Growth tiers to the same niche; content-led acquisition from dogfood channel; no broad-market spend until retention proven."),
])
P("Messaging guardrails: faster production and measurable learning — never instant growth, guaranteed virality, or guaranteed copyright safety.")

H("17. Open questions & decisions needed")
bullets([
    "Final V1 format scope: two-person only at launch, screen recording in V1.5 — confirm with first DFY clients.",
    "Caption styles to ship in V1 (recommend 2: \"Bold\" and \"Minimal\").",
    "DFY turnaround SLA and revision policy (recommend: 48h, 1 revision round included).",
    "Results ingestion in V1: manual entry by operator vs lightweight YouTube API pull for DFY clients (recommend API for owned/connected channels from start).",
    "Rubric v1 weights: expert-set initially; recalibration cadence after 100 logged clips per workspace.",
    "Trademark clearance for \"Hukora\" (NG/US/EU) and domain finalisation (hukora.app).",
    "Voice pickup: confirm deferral to V3 and legal review trigger.",
])

H("Appendix A: Platform export specs (enforced by Safety Check)")
table(["Platform", "Format", "Max length", "Notes"], [
    ["YouTube Shorts", "9:16 · 1080×1920 · H.264/AAC", "≤3:00", "HK? — captions burned-in recommended; avoid top/bottom rails"],
    ["Instagram Reels", "9:16 · 1080×1920", "≤90s recommended sweet spot", "Keep text out of bottom caption zone"],
    ["TikTok", "9:16 · 1080×1920", "Per-account limits; ≤90s default pack", "Right rail is UI — keep captions left-of-rail"],
    ["All (master)", "9:16 master + .srt + loudness −14 LUFS, TP ≤ −1 dBTP", "—", "Safe-zone overlay check pre-export"],
], widths=[1.4, 2.2, 1.4, 1.5], fontsize=9.5)

H("Appendix B: Glossary")
table(["Term", "Meaning"], [
    ["Clip ledger", "Append-only record of every clip's prediction, assets and measured outcomes — Hukora's core dataset."],
    ["Hook", "The opening line(s) of a clip (≤3s) drawn from the speaker's strongest transcript line."],
    ["DFY", "Done-For-You service tier: Hukora team operates the product and reviews every clip."],
    ["Rubric", "The explainable scoring model (factors + weights, versioned) used to rank clips/hooks."],
    ["Prediction-vs-Reality", "Scorecard comparing predicted rank/retention signals to actual posted performance."],
    ["Safety Check", "Pre-publish validation + risk flags. An early warning system, not a clearance guarantee."],
    ["Voice pickup (V3)", "Verified-voice repair of short flubbed phrases with explicit approval — ships last."],
], widths=[1.7, 4.8], fontsize=9.5)

doc.add_paragraph()
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("— End of PRD v1.0 —"); r.italic = True; r.font.color.rgb = RGBColor(0x71, 0x71, 0x7A)

out = "/home/user/Hukora-PRD.docx"
doc.save(out)
print("saved", out)
