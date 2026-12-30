# Hukora — live product (Slices 1–7 + Caption Studio shipped)

**Status (2026-12-30):** full pipeline live-tested — ingest (upload/Drive/Vimeo/YouTube-link) → Whisper transcribe → clip suggest (rubric scores + hook variants) → 9:16 export with word-animated captions/poster/pack → Script Studio (Piper voiceover) → Video Studio scenes (local draft; FLUX key-gated) → approve/schedule/post gates → results → scorecard + weekly digest. **Vitest gate: 35 tests passing.** `next build` ✅ · production server `next start` :3000. **Fly.io UI preview is live at <https://tryhukora.xyz>** (also <https://www.tryhukora.xyz> and <https://hukora-ui.fly.dev>) — Node-only, ephemeral, operator-PIN gated, media actions unavailable; see [`deploy/fly/README.md`](deploy/fly/README.md). The full Docker/Compose stack is prepared for a later DigitalOcean Droplet; Oracle artifacts remain in [`deploy/oracle/README.md`](deploy/oracle/README.md) as a fallback. Docs: **`HANDOVER.md`** (state, stack, audit, deployment + 3-month cost) · **`AGENTS.md`** (agent contract) · **`prompts.md`** (copy-paste agent prompts).

**Stack:** Next.js 15.5 (App Router) + React 19 + TypeScript + Tailwind 4 · JSON file store (single-writer; Postgres planned) · in-process jobs · FFmpeg static · faster-whisper + Piper + OpenCV Python sidecars · Vitest 5 · Fly preview (`Dockerfile.ui`) + all-in-one Docker/Compose image for the full stack · key-gated adapters (Drive/YouTube/Vimeo/FLUX/SES).

**App screens:** `/app` Review · `/app/projects` · `/app/episodes/[id]` editor (transcript, clips, Caption Studio, Script/Video Studio) · `/app/calendar` · `/app/scorecard` · `/app/radar` · `/app/learn` · `/app/dfy` · `/app/settings` · `/ops` operator console (PIN via `HUKORA_OPERATOR_PIN`).

> Historical notes below (UI origin + changelog) are kept for provenance; where they conflict with the status block above, the status block + `HANDOVER.md` win.

# Hukora — Hybrid UI (Phase 2 preview)

Direction chosen: **Editorial Studio (B) for the landing page and visual style,
Screening Room (A) for the clip review screen, restyled in B's light theme.**

- **[/](/hukora-web/app/page.tsx) — Landing:** all 14 sections in the light editorial style
  with the motion layer (`app/components/motion/`): hide-on-scroll nav + circle-expansion menu,
  hero with rotating word + drifting clip stack, marquee, manifesto word-brightening, ranked
  rows with cursor-following previews, episode-split timeline, predicted-vs-actual chart with
  "What changes next week", before-you-post audio/safety cards, stacking process cards,
  Done-For-You form, pricing, FAQ accordion, closing CTA and outlined footer wordmark.
  Lenis smooth scroll applies to this page only; a mobile sticky "Try it free" bar appears
  after the hero and hides while a form is on screen.
- **[/app](/hukora-web/app/app/page.tsx) — Clip review:** one clip large at centre, filmstrip
  below, details on demand, keyboard-driven (←/→, A/R/E, 1–3, D, Space). Gentle states only —
  no trailing dot or smooth-scroll override in the app.
- **/a** redirects to /app, **/b** redirects to / (previous directions).

Pre-Phase-2 fixes applied: rank order now strictly follows expected retention (72% → 50% by rank);
hook scores are plain words (Strongest / Strong / Good / Okay) with the top hook preselected;
no content is repeated between the ranked rows and the expanded review; small text is ≥12px;
Signal-dark (`#B42318`, derived) is used for small accent text on light to meet WCAG AA.

## Run it

```bash
npm ci
npm run dev        # http://localhost:3000  (/ landing, /app review)
# or production:
npm run build && npm run start

npm run typecheck  # REQUIRED gate (tsc --noEmit) — must pass before any "done" claim
npm test           # REQUIRED gate (Vitest pure-lib suite, 35 tests)
```

**Fly UI preview (live):** <https://tryhukora.xyz> (also <https://www.tryhukora.xyz> and <https://hukora-ui.fly.dev>) — Node-only `Dockerfile.ui`, one 512 MB Machine, ephemeral store, no media pipeline. The API is PIN-gated; unlock at `/ops`. Runbook: [`deploy/fly/README.md`](deploy/fly/README.md).

**Full-stack Docker:** `docker compose up -d --build` builds the all-in-one image
(Next.js + FFmpeg + Python/Whisper/Piper) and runs it behind Caddy with HTTPS.
Use it on the planned DigitalOcean Droplet later; the Oracle Always Free runbook in
[`deploy/oracle/README.md`](deploy/oracle/README.md) is retained as a host-specific fallback.

Full runbook (Python ASR/TTS runtime in sibling `../asr-runtime/`, FFmpeg, env keys) → `HANDOVER.md` §5. Env: copy `.env.example` → `.env.local` (app boots with no keys; integrations gate off with 501s).

## Brand source & tokens

Identity comes from the approved Hukora brand pack (Styleguide v1.0):
`brand/svg/` (masters) and `public/brand/` (wordmark-light/dark PNGs, Play-O tile, avatar).
No logo, palette or font was invented. Shared tokens live in **`brand/tokens.ts`**
(mirrored as Tailwind v4 `@theme` variables in `app/globals.css`).

From the brand (exact): Ink `#131315`, Signal `#FF3B1F`, Paper `#FFFFFF`, Bone `#F8F8F6`,
Surface `#17171C`, Slate `#71717A`, Poppins, R1 wordmark + A Play-O tile geometry,
Proof green `#34D399`, gradient `#7C3AED → #06B6D4` (campaigns only — unused in this UI).

**Derived** (gap-fillers computed from brand hues, listed in `brand/tokens.ts`):
success-ink `#065F46`, warning `#B45309` + tint `#FEF3E2`, danger `#C81E1E` + tint `#FDECEA`,
bone border `#E4E4DE`, muted-on-dark `#A1A1AA`, elevated surfaces `#1E1E24` / `#FFFFFF`,
scrim `rgba(19,19,21,.72)`, Signal as focus ring.

## Data & API stubs

- `lib/mock-data.ts` — the one consistent sample: Ep. 24 of *Shipping Small: AI Products*,
  a 45-minute two-person podcast → **8 clips, 3 hooks each, Clip 5 has a music risk**.
  Labelled “Sample data” in the UI.
- `lib/api.ts` — typed stubs with the intended endpoints in comments:
  `getProject`, `getClips`, `selectHook`, `updateClipStatus`, `getChecks`, `getResults` (Phase 2),
  `requestDFY` (Phase 2). To go live, replace each body with
  `fetch(\`${API_BASE}/...\`, ...)` — signatures and return types stay the same.
  Results land in Phase 2 (predicted-vs-actual scorecard); until then `getResults` returns `null`.

## Behaviour notes

- Paste-a-link runs a short simulated pipeline (Cleaning audio → Finding clips →
  Writing hooks → Safety check), then reveals the sample week. “See a real example” skips the typing.
- Clip previews are 9:16 frames with poster art and word-by-word burned-in style captions that
  follow the selected hook; play/pause is simulated. Before/after audio toggle shows simulated
  noise-floor/loudness meters.
- **Direction A keyboard:** ←/→ navigate · A accept · R reject · E edit · 1–3 hooks · D details · Space play.
- Accessibility: focus-visible Signal rings, aria-live status toasts, labelled controls,
  `prefers-reduced-motion` respected (transitions/animations collapse, progress runs faster),
  layouts verified at 390px width up to desktop. Contrast targets WCAG AA
  (Signal reserved for large/bold/active states).

## Screenshots

`screenshots2/` and `screenshots3/` contain desktop (1440×900) and mobile (390×844) captures
(regenerate with `node screenshots2.mjs` / `node screenshots3.mjs`).

```bash
npm run build && npm run start   # in another terminal
node screenshots.mjs             # Playwright; captures a/b × hero/review × desktop/mobile
```

## Phase 2 (after direction choice)

Landing page (six stages, before/after, prediction-vs-result signature section incl. a miss,
safety report, pricing, DFY section + stubbed application form) and the full app shell
(projects grid, Learn screen, DFY approval queue, settings quota meter, loading/empty/error states),
wiring `lib/api.ts` to real endpoints.

## App shell (Phase 2)

All `/app/*` routes share `app/app/layout.tsx` (sticky header, section tabs, SAMPLE DATA badge,
prototype-state demo links in the footer). Pages: `/app` clip review (Screening Room layout,
light theme; accepts `?project=&clip=`), `/app/projects` project grid, `/app/learn`
predicted-vs-actual + hook-type stats + weekly trend + insights, `/app/dfy` approval queue
with approve/request-changes actions, `/app/settings` plan & quota + preferences.
Each shell page demonstrates loading skeletons, plus empty/error states via `?demo=empty|error`.
`lib/api.ts` stubs cover projects, clips, hooks, status, checks, results, Learn aggregation,
DFY queue/actions, settings, and the DFY application — swap bodies for real endpoints later.
Captures: `screenshots4/` (regenerate with `node screenshots4.mjs`).


## Redesign step 1 — screening-room direction (awaiting approval)

The landing page (`/`) has been rebuilt to the new visual direction **for approval**:
design system (warm black `#0B0A09`, ivory, hairlines, Instrument Serif display + Geist UI,
Signal `#FF3B1F` used sparingly), hero, film strip of real clips, statement, and
"Your week" (five-clip index with a fixed preview column). App screens are untouched
in this pass; the remaining landing sections follow after approval.

Real sample footage lives in `public/media/` (`clip-01..08.mp4` + `.webp` posters,
1080×1920, one warm grade). Sources and licences are recorded in
`public/media/CREDITS.md` + `manifest.json` (Mixkit Stock Video Free License);
the people shown are stock performers, labelled "Sample footage" in the UI.

QA artifacts: `screenshots-redesign/contact-sheet.png` (390/768/1440/1920),
`screenshots-redesign/recording.webm`, per-width PNGs in the same folder.
Scripts: `screenshots-redesign.mjs` (stills), `record.mjs` (recording).
The previous landing code is preserved in `redesign-backup/`.

## Landing redesign — full pass (2026-12-25)

Warm-black screening-room landing (`app/page.tsx` + `app/components/redesign/`),
all sections: hero (fanned posters + playing front clip, one SAMPLE FOOTAGE
label), film strip (8 distinct people, posters-only until hover), statement,
Your week (ranked rows, sticky preview with hook + sample-review link only),
One episode (chronological timeline, scroll lifts each moment into a clip),
Predicted vs actual (the only ivory section; −9 pts miss, full table behind
"See all results"), Before you post (audio before/after switch, music warning
once, no claim-free promise), How it works (six steps, one pinned panel,
poster media), Done-For-You (from $300/month, no client-count/reply claims),
Pricing (Free $0 / Creator $19 / Growth $39, spec items only), FAQ, closing
CTA, footer. Lenis on landing only; mobile sticky CTA hides while a form is
on screen (never two "Try it free" at once).

Performance budget: `ManagedVideo` loads/plays only while intersecting AND
active; off-screen it pauses and unloads its source. BeforePost gates the
same way. Live probes in headed Chromium: at most 1 video playing at any
sampled stop, 2 while a week preview crossfades; hero confirmed unloaded
(src cleared, readyState 0) after scrolling away. Note: `currentSrc` stays
sticky in Chromium after unload — use the `src` attribute / readyState.

Contrast (WCAG, computed): ivory/night 17.3:1, fog/night 10.1:1, fog at 65%
dim 4.7:1 (fog lightened #A8A198→#BEB8B2), white on signal-dark buttons
4.8:1 (buttons moved off raw Signal), signal-ink on ivory 5.7:1.

QA artifacts: `screenshots-full/` (13 sections × 390/768/1440/1920 +
interactive states + contact-sheet-1440.jpg) and
`screenshots-full/hukora-landing-recording.webm` (headed Chromium under Xvfb;
sandbox is 2 GB RAM with software decode, so the renderer died at the
Predicted jump — recording covers hero playback/captions and Your week).
App screens (`/app/*`) intentionally untouched pending approval.

## Decisions — 2026-12-25 (post-PRD review)

- **Next milestone: design finish first.** Restyle app screens into the warm-black
  system + logo font refresh, then build the V1 pipeline.
- **V1 format scope: all three** — talking-head, two-person AND screen recording
  (deviates from PRD §17/V1.5; screen reframing enters V1 scope).
- **Results ingestion: YouTube API where channels are connected, manual entry
  fallback** (PRD recommendation).
- Building toward: V1 *Sell* (DFY beachhead, 3 clients ≈ $300/mo, ledger on 100%
  of clips) → V1.5 posting APIs → V2 *Learn* (Retention Coach, correlation >0.4)
  → V3 *Expand*. North star: median avg-view-duration per workspace trending up.

## Design finish — logo B + app restyle (2026-12-25)

- **Logo direction B adopted:** Instrument Serif lowercase wordmark with the
  play-o device (live text + SVG, `app/components/Logo.tsx`); A tile unchanged.
  Landing header/footer + app shell all use it. Poppins PNG wordmarks retired
  from product UI (brand asset pack regeneration still pending).
- **App screens restyled** into the warm-black system (`/app` shell, Review,
  Projects, Learn, Done-For-You, Settings): night surfaces, hairlines, serif
  display titles/stats, AA-safe signal-dark buttons, semantic colors remapped
  for dark (emerald-400 proof green, amber-400 warning, red-400 danger).
  Functionality and mock data unchanged. QA shots: `screenshots-full/app-restyle/`.
- Next: V1 DFY pipeline (auth/workspace, ingest, ASR, Clip Studio, Hook Lab,
  Safety Check, export, ledger with API+manual results, operator console).
- **Font unification (2026-12-25):** Poppins retired product-wide. Base sans is
  now Geist 400–700 (`--font-sans`; 600/700 woff2 added) — the same UI voice as
  the landing; Instrument Serif remains display/wordmark. Removed unused light
  tokens (paper/bone/slate/line/success/warning/danger…), 8 dead pre-redesign
  motion components, Poppins files, and old wordmark PNGs.
- **Brand pack regenerated** with the serif wordmark (`hukora/generate_assets.py`
  → Instrument Serif TTF, ring ratio 0.10): 58 files + refreshed
  `hukora-brand-assets.zip`.

### V1 Slice 1 — ingest + clip ledger (2026-12-25)
Real backend landed alongside the sample UI. Data model follows PRD §8
exactly (`lib/ledger-types.ts`); rubric `v1.0-expert` weights in
`lib/rubric.ts`; plan length caps enforced at ingest (422 + upgrade path).

- **Store:** `lib/store.ts` — JSON-file ledger (`data/hukora-store.json`,
  override with `HUKORA_DATA_FILE`), atomic writes, append-only snapshots,
  immutable prediction logs, audit trail. Seeded from the sample dataset
  (Ep.23–25, incl. Ep.24's results with the clip-3 miss). Delete the data
  file to reseed. Production swap: same module API over Postgres/SQLite.
- **API:** `GET/POST /api/workspaces` · `GET/POST /api/episodes` (YouTube
  URL probe + ID extraction; SRT/VTT/paste transcript parsed to timed
  segments; no transcript →▲queued for ASR) · `GET /api/episodes/:id` ·
  `POST /api/clips` (clip + hook + prediction log, rubric-stamped) ·
  `POST /api/clips/:id/post` · `POST /api/clips/:id/results` (manual,
  append-only) · `POST /api/clips/:id/results/youtube` (YouTube Data API
  v3 views/likes/comments; honest 501 until `YOUTUBE_API_KEY` set;
  retention/AVD need Analytics OAuth — channel-connect slice) ·
  `GET /api/ledger` (rows + completeness stats + audit) · `GET /api/health`.
- **Operator console `/ops`:** create workspaces, ingest, log clips +
  predictions, mark posted, append results / pull YouTube, ledger +
  audit views. PIN-gated via `HUKORA_OPERATOR_PIN` (middleware + session
  cookie); unset = open dev mode with a visible warning. Linked from the
  app header ("Operator") and the DFY page banner.
- **Projects page:** "New project" is now a working ingest panel; ingested
  episodes appear in a "From the live ledger" grid above the sample set.
- **Env:** see `.env.example` (`HUKORA_OPERATOR_PIN`, `YOUTUBE_API_KEY`,
  `HUKORA_DATA_FILE`).
- **Verified end-to-end:** API flow (workspace → ingest w/ SRT → over-cap
  422 → clip+prediction → post → YouTube 501 → manual results → ledger
  delta/stats/audit) + screenshots `screenshots-full/app-restyle/`
  (`1440-ops-top`, `1440-ops-ledger`, `390-ops-top`, `1440-projects-ingest`).
- **Next slices:** ASR + diarization engine (Whisper) · Clip Studio
  moment-finding/ranking + 9:16 render/captions · Hook Lab generation ·
  Safety Check · export pack · Learn page wired to real ledger stats ·
  YouTube OAuth channel connect (retention curves) · billing.

### V1 Slice 2 — upload, transcription, transcript editor (2026-12-27)
Master build prompt rules now enforced in code: **rights first** (every
select source carries a rights basis + proof note + attestedBy; URL ingest
and upload both 422 `rights_required` without attestation — displayed as
"No source, no render") and **no ripping** (links are metadata/research
only via the YouTube API; transcription requires an uploaded file).

- **Upload:** `POST /api/episodes/upload` (multipart, 512 MB slice cap —
  production moves to S3 presigned) → saved under `data/uploads/<ep>/`,
  probed with FFmpeg (duration/size/audio), plan-cap enforced.
- **ASR:** local Whisper via faster-whisper (`lib/asr.ts` adapter +
  `lib/asr_whisper.py`; CPU int8, `ASR_MODEL` env, default `tiny`) as an
  async job (`POST /api/episodes/:id/transcribe` → 202, poll
  `GET /api/jobs/:id`). Word timestamps + per-segment confidence stored;
  speakers start as "Speaker 1" (diarization adapter later — no fake
  labels). FFmpeg: workspace `bin/ffmpeg.xz` extracted to tmp on demand.
- **Editor:** `/app/episodes/:id` — Range-streamed media (`/api/media/:id`),
  click segment/word to seek, live word highlighting, inline speaker +
  text edits, low-confidence flags, save → `PATCH .../transcript` with
  audit entry. Linked from Projects live cards and the /ops upload panel.
- **Verified with a real file:** Piper-generated 22 s speech → upload
  (422 without rights; 201 + probe with) → Whisper job done (~10 s warm)
  → 9 segments/word timings in store → speaker relabel persisted →
  audit `transcript.created` + `transcript.edited`. Screenshots:
  `screenshots-full/app-restyle/1440-editor-top|1440-editor-words|390-editor-top|1440-ops-upload.png`.
  Honest limits: tested on 22 s (30-min files run the same async path,
  minutes-scale on tiny); accuracy improves with `ASR_MODEL=base`;
  Amazon Transcribe comparison deferred (adapter seam ready).
- **Next (Slice 3, awaiting approval):** moment ranking + 9:16 reframe +
  captions + export — one upload → 5 postable clips with reasons.

---

## Slice 2.5 — Link import (Drive / Vimeo / YouTube) + basic Slice 3 clipping (2026-12-27)

Per directive: import first, test, then clipping, stop for approval. **Rule 2 stands — no yt-dlp/scraping/downloader services.** Links are used only via official APIs; video bytes are downloaded only from the owner's own Drive/Vimeo account or uploaded/attached by the user.

**Libraries**
- `lib/importers.ts` — Google Drive API v3 (OAuth refresh-token flow via `GOOGLE_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN`, else `GOOGLE_DRIVE_API_KEY`; 501 `drive_not_configured` with setup hint when neither is set), capped streaming download (`streamToFile`); Vimeo API (`VIMEO_ACCESS_TOKEN`, `/me/videos/:id` — only videos the connected account owns; 501 `vimeo_not_connected`, 422 `vimeo_no_download` when the plan exposes no file); YouTube metadata only (Data API with `YOUTUBE_API_KEY`, else keyless oEmbed fallback — never downloads video). API keys/tokens are server-side only, never sent to the browser.
- `lib/clips-suggest.ts` — deterministic moment ranking: 15–90s windows scored on the v1.0 rubric factors (hook .25 / standalone .20 / density .20 / energy .15 / completeness .10 / diversity .10), honest plain-language reasons, hook text from the speaker's own words, dedupe by overlap/Jaccard.
- `lib/render.ts` — FFmpeg 9:16 export (1080×1920): ASS burned captions in the safe zone + sidecar SRT, loudnorm −14 LUFS. `screen` → blurred-fill letterbox; `talking-head`/`two-person` → aspect-fill crop; audio-only → branded slate. Rights gate in the job runner (Rule 1: no rights, no render).
- `lib/asr.ts` default model `tiny` → `base` (`ASR_MODEL` env still overrides). `lib/server-http.ts` gained shared `parseRights`/`rightsRequiredResponse`. `lib/api.ts` gained import/attach/suggest/edit/export helpers; episode detail now includes `clips`.

**Routes** — `episodes/import/{drive,vimeo,youtube}` · `episodes/[id]/attach` (attach the owner's original file to a link-imported episode) · `episodes/[id]/suggest-clips` (persists draft clips + HookVariant + immutable PredictionLog) · `clips/[id]` PATCH (adjust start/end/title; invalidates prior export) · `clips/[id]/export` (rights/file/duplicate guards, 202 + job) · `exports/[clipId]/[file]` (Range-capable MP4/SRT serving from `data/exports/<clipId>/`). All import paths require rights basis + attestation; plan caps enforced (422 with `upgradePath`).

**UI** — `/ops` "Import a video (link)" panel (source select, rights fields, result card, transcribe shortcut); episode editor gains an external-source card (thumbnail, provider metadata, attach-file input, YouTube-nocookie embed when no file attached) and a **Clips** panel (Suggest → reasons/scores → adjust start/end → Export → MP4/SRT links with job polling).

**Verified 2026-12-27** (sandbox; libs compiled directly because full `next build` OOMs in this 2 GB sandbox — see note):
- YouTube import of the user's link via the live dev server: **201**, correct title/channel/thumbnail, `storedFileName: null` (metadata-only, as designed — attach step pending a file).
- Drive/Vimeo with no keys configured: **501** `drive_not_configured` / `vimeo_not_connected` with actionable setup messages.
- Suggest logic on the real ASR test episode: 1 moment in the 22s clip — `[5.3s–21.8s] score 66, predRet 66%`, title "Nobody believes the demo.", reason "Complete claim → payoff arc".
- Export (`runExportJob` on `clip-d03ae43a`): **done in 7.4s** — 1080×1920 h264 30fps + AAC 48kHz stereo, 16.5s, 451 KB; burned captions verified visually; SRT clause-timed.

**Pending / notes**
- Production `next build` exceeds this sandbox's 2 GB RAM (worker SIGKILL; earlier attempts also timed out under load). Full typecheck/build should be confirmed on a ≥4 GB machine or CI. Dev mode compiles per-route fine.
- Drive/Vimeo happy-path download needs the user's keys (`GOOGLE_DRIVE_API_KEY` or OAuth trio; `VIMEO_ACCESS_TOKEN` optional). Keys go in `.env.local` (git-ignored), never the repo.
- Next test (awaiting user): the user's own 10–30 min video via Drive link → import → transcribe (base) → suggest → export; report processing time/errors/clips, then stop.

---

## Slice 3 proper — Clip Studio depth (2026-12-28)

Built on the basic Slice 3 engine; all rules enforced in code, not just copy.

- **Hook dedupe + variants** (`lib/clips-suggest.ts`, `lib/similarity.ts`): candidates whose opening line is ≥0.65 similar to an accepted clip's hook are rejected (the speaker repeating a line no longer yields twin Shorts). Each suggestion carries up to 3 hook variants (actual first line + strongest claim-like sentences from inside the window) as `HookVariant` ledger rows; operator taps one in the editor (`selectedHook`, PATCH `/api/clips/:id`).
- **Rule 3 — original-value gate**: `assessOriginalValue()` scores each window for teaching markers (direct instruction, explanation, stance/warning, quantified results). `pass` ≥2 groups, `warn` 1, `fail` 0 with reasons stored on the clip. Export returns **422 `original_value_required`** on `fail` unless `{force:true}` (deliberate operator override, visible in UI). Recomputed automatically on retiming.
- **Rule 4 — similarity warning**: at suggest time each clip is compared (Jaccard over content words, title + transcript) against already-**posted** Shorts in the workspace; ≥50% overlap attaches a `similarityWarning` naming the earlier Short.
- **Reframe per format** (`lib/render.ts`):
  - `screen` → blur-fill letterbox (unchanged, proven on the Drive test video)
  - `two-person` (landscape) → side-by-side speakers stacked into a vertical split, each full-width 1080×960
  - `talking-head` (landscape) → **face-aware crop**: 1 fps frames → `lib/face_crop.py` (OpenCV Haar, pinned `opencv-python-headless==4.10.0.84` in `asr-runtime/.venv`) → median face center (frame fractions) → 9:16 crop window follows the face; no face → center crop fallback
  - portrait/audio-only → aspect-fill crop / branded slate (unchanged)
- **Thumbnails**: `poster.jpg` per clip — generated from the source at suggest time (background, best-effort) and refreshed from the render at export; shown in the Clips panel.
- **Export pack**: every export writes `pack.json` (title, selected hook, variants, window, framing, prediction + reasons, original-value verdict, similarity warning, file list) next to `clip-9x16.mp4`/`captions.srt`; served via `/api/exports/:clipId/:file` (now incl. `poster.jpg`, `pack.json`).

**Verified 2026-12-28**: `tsc --noEmit` clean. On the real Drive episode (`ep-4e33bc74`): re-suggest produced 4 new clips (previous export's window correctly skipped as already-logged) with 3 hook variants each, no duplicate hooks (max pairwise hook similarity 0.62 < 0.65 gate; earlier run had an exact-duplicate hook), posters for all clips, top-clip export in 65 s with correct `pack.json`; retiming a clip onto the narration intro flipped its verdict to `fail`, export then returned 422, `force:true` exported successfully; hook reselection persisted. Synthetic renders proved the two-person stacked split (red/blue halves) and talking-head crop fallback; face detection proven on landing footage (off-center faces located; no-face footage → null → center crop). A real talking-head/two-person E2E still needs a sample video in those formats.

**New dependency**: `opencv-python-headless==4.10.0.84` in `asr-runtime/.venv` (used only by `lib/face_crop.py`; missing cv2 degrades to center crop, never fails an export).

---

## Slices 4–7 — Script Studio · Video Studio · Review/Calendar/Scorecard · Trend Radar (2026-12-28)

Built back-to-back per operator instruction; each slice typechecked + live-tested before the next.

**Slice 4 — Script Studio** (`lib/script-studio.ts`, `app/api/clips/[id]/script{,/voiceover}`)
- Deterministic script drafts from the clip's transcript (hook = chosen HookVariant, points = strongest claim sentences, CTA); operator edits full text or sections, approves explicitly (audit-logged).
- Piper TTS voiceover (`voiceover.wav`, $0, local; `PIPER_VOICE` overridable) with `disclosureRequired` flag for synthetic voice (Rule 7); export `{voiceover:true}` muxes it over the clip (loudnorm −14 preserved).
- Verified: draft→approve→disclosure→10 s synth→voiceover export on `clip-2f6fda2f`.

**Slice 5 — Video Studio** (`lib/video-studio.ts`, `lib/flux.ts`, `app/api/clips/[id]/studio`)
- Scene planning from the script (hook/points/cta → timed scenes + visual prompts with the operator-locked `characterPrompt` woven in for consistency).
- `render-draft`: local FFmpeg title-card storyboard stitched to `studio-draft.mp4` ($0) — honest placeholder frames, labeled as such.
- `generate`: FLUX1.1 [pro] still per scene via the official BFL API (verified against docs.bfl.ai: `POST /v1/flux-pro-1.1` {prompt,width,height} + `x-key`, poll `polling_url`, download `result.sample` immediately — signed URLs expire in ~10 min), ~$0.04/image with per-job cost estimates and audit lines. Gated **501 `flux_not_configured`** without `BFL_API_KEY`. Stills-first, per the master plan; no video-gen spend.
- Verified: 4 scenes planned, character prompt applied, draft rendered (25.6 s, voiceover muxed), FLUX gate returns 501 with setup steps. Live FLUX generation itself awaits a key.

**Slice 6 — Review / Calendar / Scorecard**
- Rule 5 enforced server-side: `POST /clips/:id/post` returns **422 `approval_required`** unless status is `approved` (or `{force:true}` deliberate override). Approve + schedule via the clips PATCH (`approve`, `scheduledAt`).
- `GET /api/calendar` (scheduled window + overdue) → `/app/calendar`; `GET /api/scorecard` (ledger stats + per-clip predicted-vs-actual) → `/app/scorecard`. Nav gained Calendar/Scorecard/Radar.
- Verified end-to-end: draft post blocked (422) → approve → schedule → calendar hit → post 201; scorecard live (median actual 61%, mean abs error 2.3 pts on sample data).

**Slice 7 — Trend Radar + digest** (`lib/digest.ts`, `app/api/trends*`, `app/api/digest{,/email}`, `/app/radar`)
- Trend inbox: capture (title/URL/note/tags), link a trend to an episode (Radar → pipeline), audit-logged.
- Weekly digest: deterministic text from the ledger (posted in window, median actual retention, mean abs error, best/worst calls, queue counts, trends) — preview works today.
- Email: `POST /api/digest/email` → **501 `ses_not_configured`** until `AWS_SES_FROM` + credentials exist (then sends via SES; currently returns the gated 501 with setup steps).
- Verified: capture→list→link→digest (stats + body correct)→email gate 501 with digest attached.

**Production build: ✅ `next build` exit 0** (2026-12-28, 4 GB sandbox; earlier 2 GB OOMs recorded in Slice 2.5 notes no longer apply). Server runs via `next start`. `.env.example` now documents all keys (Drive/Google OAuth, Vimeo, YouTube, BFL, SES, ASR_MODEL, PIPER_VOICE).

**Still gated on operator keys/accounts** (by design, fail-closed with setup messages): Drive OAuth (API-key path live), Vimeo token, YouTube Data API stats, BFL FLUX generation, SES email, AWS/Postgres/S3 production infra (JSON store + local jobs remain the single-operator implementation).

---

## Caption Studio + test gate + YouTube boundary (2026-12-29)

**YouTube boundary (non-negotiable):** YouTube links remain **metadata/research only**. Neither the YouTube Data API nor YouTube OAuth exposes raw video bytes, and Hukora still does not ship yt-dlp/scrapers/downloader services (Rule 2). To clip a YouTube video, the owner must export the original from YouTube Studio (where available), then upload/attach that file with a rights basis. The UI and the `transcribe`/`export` 422 messages now say this explicitly. There is no downloader behind `YOUTUBE_API_KEY`.

**Caption Studio** (`lib/captions.ts`, `lib/ledger-types.ts`, `lib/render.ts`, `app/api/clips/[id]/route.ts`, `/app/episodes/[id]`)
- Per-clip `CaptionStyle` with presets (Hukora Classic, Editorial Serif, Signal Impact), selectable fonts (Geist, Instrument Serif, Bebas Neue), size, bold/italic/uppercase, text/accent/outline colours, lower/centre position, and motion (word-pop / fade / static).
- Word-timed ASR is chunked into short cue groups; word-pop emits one ASS event per active word so the Signal accent visibly moves with the speaker. Transcripts without word timings fall back to segment cadence — no invented timings.
- Fonts are bundled under `public/fonts/captions/` with SIL OFL license texts shipped alongside; FFmpeg resolves them via `fontsdir` so exports look the same on every host. Live web preview approximates the burn-in.
- Export writes `captions.ass` (styled/animated), `captions.srt` (portable plain text), `pack.json` (style + word-timed flag) and exposes a true download (`?download=1`) alongside in-browser playback. Styling changes invalidate an existing export; they are refused while a render is active.
- **Verified end-to-end** with a 29 s test source: licensed Mixkit sample footage + original synthetic Piper narration (rights note `written-permission`) → upload → Whisper `base` 9 segments with word timings → suggest (window 2.6–18.3 s, Rule 3 pass) → Signal Impact/Bebas Neue export → 15.7 s 1080×1920 H.264/AAC, 7.3 MB. Frames confirm the moving Signal accent, and Geist + Instrument Serif italic smoke renders confirm the other bundled fonts. Test media is local/gitignored, not committed.

**Test gate** (`tests/`, `npm test`)
- Vitest 5.1.2, 35 tests across similarity/original-value, transcript parsing, digest math, script drafting, moment suggestions, and the new caption engine.
- `npm test` fails-capable: it caught an SRT round-trip bug (adjacent cues lacked the blank-line separator) and a speaker-label parser gap (`Speaker 1:` with digits). Both fixed.
- **CI:** `.github/workflows/ci.yml` runs `npm ci → typecheck → test → build` on main and PRs. First run succeeded on GitHub (`39cce93`, 2026-12-30); branch protection still needs to be enabled by the operator.

**Env / planned AI:** `.env.example` documents `YOUTUBE_API_KEY` with its metadata-only boundary and adds placeholders for **planned** DeepSeek and Claude adapters (`DEEPSEEK_API_KEY`, `ANTHROPIC_API_KEY` plus model vars). No feature reads the AI keys yet; adapters are a later slice, not claimed as live.

**Oracle Cloud Always Free deployment (2026-12-30):** added `Dockerfile`, `docker-compose.yml`, Caddy TLS config, and the `deploy/oracle/` runbook. The all-in-one image was built and run locally: health seeded clean, container Whisper transcribed, and the container exported captions/MP4. The actual ARM VM deploy has not run: Oracle signup was blocked. The Oracle runbook is retained as a fallback; the chosen full-stack direction is now a DigitalOcean Droplet later. The project still avoids Vercel/Cloudflare Workers unless the media worker is split out later.

---

## Fly.io UI preview (2026-12-30)

**Fly image + config:** added `Dockerfile.ui` (Node-only, ~208 MB) and `fly.toml`; app `hukora-ui` is live at <https://tryhukora.xyz> (also www and hukora-ui.fly.dev; org `personal`, one `shared-cpu-1x` / 512 MB Machine in `lhr`, always on, no volume). Estimated cost ~$3.70/mo at Fly list rates; the org is on the Developer plan.

**What the preview is:** Next.js UI + JSON API only. Sample-data screens (landing, Review, Learn, DFY, Settings) work; Scorecard/Calendar/Radar/live Projects need the `/ops` PIN session. Upload, transcribe, suggest, export, voiceover, FLUX, and import actions fail because the image intentionally has no Python/FFmpeg/Whisper/Piper. The store is ephemeral.

**Smoke-tested live:** `/api/health` seeded clean (1 workspace / 3 episodes / 20 clips / 14 snapshots, `operatorPinRequired: true`); `/`, `/app`, `/app/projects`, `/app/scorecard`, `/app/calendar`, `/app/radar`, `/ops` returned 200; `/api/workspaces` returned 401 without the PIN cookie and 401→200 after unlock; `/api/episodes`, `/api/scorecard`, `/api/calendar`, `/api/digest` returned 200 with the cookie. The local lightweight container passed the same checks and has no `ffmpeg`/`python3`.

**Domain:** `tryhukora.xyz` is registered at Spaceship; public DNS resolves both apex and `www` to the Fly IPs (A `66.241.125.92`, AAAA `2a09:8280:1::27a:64a4:0`). Fly certificates for `tryhukora.xyz` and `www.tryhukora.xyz` are **Issued** (Let's Encrypt), HTTP redirects 301 to HTTPS, and both hostnames pass the health/page/PIN/API smoke checks. The operator PIN is stored only as a Fly secret; see [`deploy/fly/README.md`](deploy/fly/README.md).

**Later:** full-stack DigitalOcean Droplet using the existing `Dockerfile` + Compose/Caddy; repoint DNS then.
