# Hukora — Handover

_Last updated: 2026-12-30 · Status: **Slices 1–7 + Caption Studio built and live-tested · `npm test` 35/35 ✅ · `next build` ✅ exit 0 · Docker image builds/runs full pipeline ✅ · Fly.io UI preview live at https://tryhukora.xyz (apex + www; HTTPS certs Issued; also hukora-ui.fly.dev; Node-only; ephemeral store; PIN-gated APIs) · full-stack DigitalOcean Droplet planned later; Oracle signup blocked (artifacts retained)**_
_Companion docs: `README.md` (changelog + run notes) · `AGENTS.md` (agent contract) · `prompts.md` (copy-paste prompts for agents)._

## 1. What this project is

**Hukora** — "one place to find an idea, make the Short, post it, and find out whether the prediction was right."

Pipeline: ingest a long video (upload / Drive / Vimeo / YouTube-link) → transcribe (Whisper) → transcript editor → suggest ranked clips with reasons → operator trims → Caption Studio (word-animated captions, bundled fonts, colours) → export 9:16 MP4 with SRT/ASS + export pack → Script Studio original-value layer (script + optional Piper voiceover) → Video Studio scenes (local draft frames now, FLUX stills when keyed) → approve → schedule → mark posted → results (manual or YouTube API) → **Prediction-vs-Reality scorecard** → weekly digest. North star: **median actual retention trending up**. The clip ledger (append-only, rubric-versioned, predictions logged *before* posting) is the moat.

**Seven standing rules (Master Prompt — enforce in code, never silently violate):**
1. **Rights first** — clip only own / written-permission video; `rights` + proof + attestation on every source. No rights, no render.
2. **No ripping** — never download from YouTube/Vimeo URLs (no yt-dlp/scraping/downloader services). Bytes come from user upload, the owner's Drive, or the connected Vimeo account via official APIs. Links = metadata/research only.
3. **Original value required** — every Short needs commentary/voiceover OR an original script OR a clear teaching layer. Crop+captions+music alone fail (enforced: Rule 3 gate at export).
4. **No mass production** — warn when a new Short is too similar to a recent posted one (enforced: similarity warning at suggest time).
5. **Human approval before posting** — no automatic publishing (enforced: post endpoint 422s unapproved clips).
6. **Honest scores with reasons** — every prediction carries factor scores + plain-language reasons. Never promise views.
7. **Licensed media only + AI-disclosure reminder** for realistic synthetic content (script `disclosureRequired` flag).

## 2. Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 15.5** (App Router) + **React 19** + **TypeScript 5** (strict) | One app: landing `/`, `/a`, `/b`, product `/app/*`, API `/api/*` |
| Styling | **Tailwind CSS v4** (`@tailwindcss/postcss`), custom theme in `app/globals.css` | Warm-black `#0B0A09`, ivory `#F4EFE6`, signal `#FF3B1F`. Geist (UI) + Instrument Serif (display only), self-hosted in `public/fonts/` |
| Motion | `motion` (Framer Motion successor) + `lenis` (landing only) | App screens intentionally calm |
| API | Next.js route handlers, JSON; PIN middleware (`middleware.ts`, active when `HUKORA_OPERATOR_PIN` set) | No separate backend service |
| Data | **JSON file store** `data/hukora-store.json` (atomic writes, `lib/store.ts`) | Single-operator implementation. Postgres is the Phase-2 swap (see §10) |
| Jobs | In-process async jobs persisted in store `jobs[]`, polled via `/api/jobs/:id` | No Redis/queue yet (Phase 2: SQS/worker) |
| Media | **FFmpeg** static build (`bin/ffmpeg.xz` → extracted; or `$FFMPEG_PATH`/PATH) | 9:16 reframe, word-animated ASS captions with bundled fonts, loudnorm −14 LUFS |
| ASR | **faster-whisper** (Python venv `../asr-runtime/.venv`, model `base` CPU) | `lib/asr.ts` + `lib/asr_whisper.py` (stdlib-`wave` loader — see §9) |
| TTS | **Piper** (system `python3 -m piper`), voice `../asr-runtime/piper/voice.onnx` | Script Studio voiceover |
| Face detect | **OpenCV 4.10** Haar cascade (`lib/face_crop.py`) | Talking-head crop; missing cv2 → center-crop fallback |
| External APIs (all key-gated, fail-closed) | Google Drive v3 · YouTube Data/oEmbed · Vimeo · BFL FLUX · AWS SES (digest) · **planned:** DeepSeek + Anthropic Claude | Keys server-side in `.env.local` only — never browser, never repo. AI keys are placeholders until the adapter slice |
| Tests | ✅ **Vitest 5.1.2 — 35 tests** (`npm test`) | Pure-lib unit gate: similarity/Rule 3, transcript, digest, script drafting, moment suggestions, caption engine |
| Deployment | **Fly.io UI preview (live) + Docker Compose full stack for later** | Preview: https://tryhukora.xyz (also www + hukora-ui.fly.dev) — Node-only `Dockerfile.ui`, 1 shared-cpu-1x / 512 MB Machine in `lhr`, no volume, ephemeral JSON store, no media pipeline; runbook `deploy/fly/README.md`. Full stack: `Dockerfile` + `docker-compose.yml` + Caddy ready for a DigitalOcean Droplet later. Oracle runbook retained as fallback; signup blocked. Domain `tryhukora.xyz` is live at Spaceship with apex + www; Let's Encrypt certs Issued and HTTPS/page/PIN checks verified. |
| CI | ✅ GitHub Actions workflow (`.github/workflows/ci.yml`) | `npm ci` → typecheck → test → build on push to `main` + PRs; branch protection required-check setup is still manual on GitHub |

Sibling runtime (outside this repo dir, needed to run): `../asr-runtime/` (`.venv/`, `models/`, `piper/`). Pins in `../asr-runtime/runtime-requirements.txt` (recreated 2026-12-28).

## 3. Architecture map

```
app/                      Next.js App Router
  page.tsx / a / b        landing (Editorial Studio B live; A+B review variants historically)
  app/                    product shell: page=Review, projects, episodes/[id]=editor, calendar, scorecard, radar, learn, dfy, settings
  ops/                    operator console (PIN-gated): upload, link-import panel, ops status
  api/                    route handlers (see §7) — presentation only, delegate to lib/
  components/             Logo, shared UI, motion/
lib/
  store.ts                THE persistence seam: getStore/saveStore (atomic JSON), seed, backfill-on-load, buildLedger
  ledger-types.ts         all entity types (Workspace, SourceVideo, ClipRecord, ScriptRecord, TrendRecord, JobRecord…)
  rubric.ts               scoring weights + plan caps (v1.0-expert)
  importers.ts            Drive/Vimeo/YouTube official-API importers (no video bytes from YT/Vimeo URLs)
  media.ts                ffprobe-less probe + 16kHz extraction + ffmpeg resolution
  asr.ts / asr_whisper.py Whisper job runner (wave→numpy path; speaker labels manual pending diarization)
  transcript.ts           SRT/VTT parse + timecode helpers
  captions.ts             Caption Studio: presets/validation, word-timed chunks, animated ASS + SRT
  clips-suggest.ts        deterministic moment ranking (factors + reasons + hook variants)
  similarity.ts           text/hook similarity (Rule 4) + original-value assessment (Rule 3)
  render.ts               FFmpeg export (reframes, word-animated captions, loudnorm), poster + pack.json, export jobs
  script-studio.ts        script drafts, Piper TTS, voiceover jobs
  video-studio.ts         scene planning, draft-frame renderer, FLUX stitch (rides lib/flux.ts)
  flux.ts                 BFL FLUX1.1 adapter (501 without BFL_API_KEY)
  face_crop.py            OpenCV face-center fractions for talking-head crop
  digest.ts               weekly digest builder (Section 7 email is SES-gated)
  server-http.ts          shared request helpers (parseRights, jsonError, readJsonBody…)
  youtube.ts / operator.ts route-helper modules (Next route-export constraint)
  mock-data.ts            demo/landing sample content
data/
  hukora-store.json       live store (seeded demo workspace + operator test data) — committed for continuity
  uploads/<episodeId>/    source media + audio-16k.wav        (git-ignored)
  exports/<clipId>/       clip-9x16.mp4, captions.{srt,ass}, poster.jpg, pack.json, voiceover.wav, scene-*, studio-*.mp4 (git-ignored)
public/fonts/captions/    bundled OFL caption fonts (Geist, Instrument Serif, Bebas Neue) + licenses/
tests/                    Vitest pure-lib tests (35)
Dockerfile                Node + FFmpeg + Python/Whisper/Piper all-in-one image
docker-compose.yml        Hukora + Caddy, persistent data mount, health gate
deploy/oracle/            Oracle Always Free setup script, Caddyfile, full runbook
Dockerfile.ui             Node-only Fly preview image (no FFmpeg/Python)
fly.toml                  Fly preview config (hukora-ui, lhr, 512 MB)
deploy/fly/               Fly preview + tryhukora.xyz DNS/runbook
middleware.ts             PIN gate for /api/* (except health/status/unlock) when HUKORA_OPERATOR_PIN set
```

**Data flow (happy path):** `/ops` upload or import → `episodes` row + rights → transcribe job (ffmpeg extract → Whisper → segments+words) → editor (relabel/edit) → suggest-clips (rubric scores, HookVariants, PredictionLog, Rule3/Rule4 verdicts, posters) → operator trims/selects hook → Caption Studio style → export job (FFmpeg 9:16 + animated ASS + SRT/ASS + pack) → Script Studio (draft/approve/voiceover) → Video Studio (scenes/draft/FLUX) → approve clip → schedule → mark posted (PlatformPost) → results snapshots → ledger/scorecard/digest read the same append-only store.

**Boundary rules:** routes validate + delegate; business rules live in `lib/`; persistence only through `store.ts`; external APIs only through adapter modules (`importers.ts`, `flux.ts`, `youtube.ts`); nothing in `lib/` may import from `app/`; server secrets never reach client components (all keys read in route/lib server code only).

## 4. Scaffold audit (vs. top-tier-repo-scaffold skill)

Repo classification (per skill): **one repo, one service, real business rules** → presentation → application/use-case (`lib/*`) → persistence adapter (`store.ts`), infrastructure adapters behind interfaces. Current shape matches; depth is deliberately single-operator, not enterprise-ceremony. Skill: https://github.com/Gbolahan43/top-tier-repo-scaffold (read its `SKILL.md` + `references/audit-rubric.md` before restructuring).

| Dimension (weight) | Score /4 | Evidence today |
|---|---:|---|
| Reproducibility & local dev (12) | 2 | `npm ci` + documented runbook (§5) works; Python runtime pinned in `runtime-requirements.txt`; ffmpeg via PATH or bundled xz. Remaining: no doctor script |
| Architecture & boundaries (15) | 2 | Clear seams (§3); dependency direction by convention only, no automated check |
| Config & secrets (10) | 2 | `.env.example` complete; fail-closed 501s; `.env.local` git-ignored. Config untyped (scattered `process.env`) |
| Testing & quality gates (18) | 2 | `npm run typecheck` + `next build` are real, failing-capable gates ✅. **Vitest gate live: 35 tests across 6 pure-lib files** (`npm test`, ~0.5 s) ✅. Failures demonstrated during development; no skipped suites/placeholders |
| CI/CD & release (15) | 2 | Remote origin + first push ✅; GitHub Actions workflow covers `npm ci`, typecheck, tests and build on main/PRs. Branch protection/required checks still manual; deploy manual |
| Security & supply chain (10) | 1 | Lockfile committed; PIN gate; keys server-side only. No scanning, no SBOM |
| Observability & ops (10) | 1 | `/api/health` (liveness), audit log in store. No readiness split, metrics, or correlation IDs |
| Docs & decisions (10) | 2 | README slice changelog = decision history; HANDOVER/AGENTS/prompts added 2026-12-28. API docs = §7 table (keep in sync) |

Weighted ≈ **53/100 rising** ("demo-grade → promising" boundary) — the score reflects *process* maturity for a team setting, not product function: every pipeline slice is live-verified (§8). **Hard-failure check:** no committed secrets ✅, no auth bypass in single-operator model ✅ (PIN), no stub tests passed off as gates ✅ (35 real tests, failure demonstrated during development).

**Backlog by severity:**
- **P0 (do first):** enable branch protection + require the CI check on GitHub (workflow is in repo). Remote origin and first push are done. Never commit `.env.local`/`data/uploads`/`data/exports` (git-ignored ✅ verify with `git ls-files`).
- **P1:** integration smoke against `/api/health` + one export; typed config module (`lib/config.ts`) validating env at startup; liveness vs readiness (`/api/health?ready=` checks ffmpeg/venv/key presence); requirements lock for Python (`pip freeze` into `runtime-requirements.txt`). Pure-lib Vitest coverage is live (35 tests).
- **P2:** container build (non-root, pinned base) for Phase-1 deploy; structured logs; ADRs folder if/when Postgres decision is executed; diarization adapter.

## 5. Runbook

**Prereqs:** Node ≥20 · Python 3.13 · FFmpeg (on PATH, or bundled `bin/ffmpeg.xz` auto-extracted by `lib/media.ts`) · Piper TTS for voiceover (`python3 -m pip install piper-tts`, voice `.onnx` at `../asr-runtime/piper/voice.onnx` or `$PIPER_VOICE`).

```bash
# 1) JS deps
npm ci
# 2) Python ASR/TTS/vision runtime (sibling dir) — from repo parent:
python3 -m venv asr-runtime/.venv
asr-runtime/.venv/bin/pip install faster-whisper==1.2.1 numpy opencv-python-headless==4.10.0.84
python3 -m pip install piper-tts   # system python (voiceover); voice.onnx + .json beside it
# 3) env: cp .env.example .env.local  (fill keys you have; app boots fine with none — features gate off)
# 4) run
npm run dev        # http://localhost:3000
npm run build && npm run start   # production :3000
npm run typecheck  # REQUIRED gate — must pass before any "done" claim
npm test           # REQUIRED gate — Vitest (35 pure-lib tests)
```

> **Workspace slimmed for handover (2026-12-28, 445 MB → ~18 MB):** the Whisper model caches, Piper voice, bundled FFmpeg, and test uploads/exports were removed as regenerable. To restore full media features locally: install FFmpeg (`apt install ffmpeg` / `brew install ffmpeg`, or place a static build at `bin/ffmpeg.xz`); Whisper `base`/`tiny` models auto-download on first transcribe (~215 MB into the HF cache — point `HF_HOME`/`ASR_MODEL` as needed); download any en_US *medium* Piper voice (`voice.onnx` + `.json`, e.g. `en_US-lessac-medium` from rhasspy/piper-voices) to `../asr-runtime/piper/voice.onnx`. The app boots and all UI/ledger features work without them; only transcribe/export/voiceover wait on downloads.
>
> **Local Windows dev note (verified 2026-12-29):** Windows venvs put Python at `.venv\Scripts\python.exe` (not `.venv/bin/python`) and the default Python install exposes `python.exe`, not `python3`. The running local `.env.local` therefore sets `ASR_PYTHON` + `FFMPEG_PATH` and the sidecar has a local `python3.exe` shim on the dev-server PATH so Piper's `python3 -m piper` call works. The deployed target remains Linux; do not encode these Windows paths in source.
>
> **Docker/Oracle (prepared 2026-12-30):** `Dockerfile` + `docker-compose.yml` + `deploy/oracle/` provide the all-in-one Linux image, Caddy HTTPS, and the Oracle Cloud Always Free runbook. The image was built and run locally (x64): `/api/health` returned the clean seed, Whisper transcribed a 29 s test clip, and FFmpeg exported with captions. Oracle ARM64 wheel availability was checked for faster-whisper/OpenCV/Piper; Oracle signup was later blocked, so the actual ARM build/deploy has not run and the artifacts are retained as a fallback. `typescript` is a production dependency because `next.config.ts` is loaded at runtime.

**Env vars** (see `.env.example` for the annotated list): `HUKORA_DOMAIN` (Docker/Caddy only — public hostname, not read by the Next app) · `GOOGLE_DRIVE_API_KEY` (Drive link import) · `GOOGLE_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN` (Drive private/picker) · `VIMEO_ACCESS_TOKEN` · `YOUTUBE_API_KEY` (metadata/results only — never a download license) · `BFL_API_KEY` (FLUX stills) · `AWS_SES_FROM` (digest email) · **planned AI adapters:** `DEEPSEEK_API_KEY`/`DEEPSEEK_MODEL`, `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` (not wired yet; `/api/health` reports presence only) · `ASR_MODEL` (default `base`) · `ASR_PYTHON` (override Whisper python) · `HF_HOME` (Whisper cache) · `PIPER_VOICE` · `FFMPEG_PATH` · `HUKORA_FONT` (local draft studio font) · `HUKORA_DATA_FILE` (store path override) · `HUKORA_OPERATOR_PIN` (enables PIN gate).

**Restart warnings:** the store is cached in server memory. After schema-shape changes, `.env.local` edits, or external edits to `data/hukora-store.json`, **restart the server** (stale cache previously caused `store.scripts undefined` 500s — fixed by backfill-on-load + restart). Never edit the store file while the server is running.

## 6. Data model (store entities)

`workspaces` · `episodes` (rights, sourceType, external ref, storedFileName, formatProfile, plan-cap enforced at ingest) · `transcriptSegments` (words[] timings, confidence, speaker) · `clips` (window, prediction, scoreReasons, hookVariants/selectedHook, originalValueStatus/Reasons, similarityWarning, captionStyle, export/poster/pack files, status draft→approved→posted, scheduledAt, scriptId, voiceoverFile, studioFile, characterPrompt) · `hooks` (HookVariant rows) · `predictionLogs` (immutable) · `posts` · `snapshots` (append-only results) · `scripts` · `trends` · `jobs` (transcribe/export/voiceover/video; created→running→done/failed) · `audit`.

Adding a field: add to `ledger-types.ts` as optional → backfill in `store.load()` (`??=`) → seed default in `seedStore()` → use defensively (`?? []`) until backfill lands. Store was reset for handover (2026-12-28): operator test media under `data/uploads`/`data/exports` deleted with it, so the store reseeds the Ep.23–25 demo workspace on boot. Re-import real footage via Drive/upload as needed. Delete `data/hukora-store.json` anytime to reseed clean.

## 7. API surface (all under `/api`, JSON unless noted)

Health/ops: `GET /health` · `GET /ops/status` · `POST /ops/unlock`
Workspaces/episodes: `GET|POST /workspaces` · `GET|POST /episodes` (ingest JSON/SRT/VTT) · `GET /episodes/:id` (+segments, clips, scripts) · `POST /episodes/upload` (multipart) · `POST /episodes/import/{drive,vimeo,youtube}` · `POST /episodes/:id/attach` · `POST /episodes/:id/transcribe` · `PATCH /episodes/:id/transcript` · `GET /media/:episodeId` (range streaming)
Clips: `POST /clips` · `PATCH /clips/:id` (title/timing/hook/character/schedule/approve/**captionStyle**, refused while an export is active) · `POST /clips/:id/suggest-clips` is under episodes · `POST /clips/:id/export {force?,voiceover?}` · `POST /clips/:id/post {platform,url?,force?}` · `GET|POST /clips/:id/results` + `POST /clips/:id/results/youtube` (501 w/o key) · `GET /exports/:clipId/:file` (mp4/srt/ass/poster/pack/studio, range-capable; `?download=1` sets attachment) · `GET /jobs/:id`
Script/Studio: `GET|POST|PATCH /clips/:id/script` · `POST /clips/:id/script/voiceover` · `POST /clips/:id/studio {action: scenes|render-draft|generate}`
Review: `GET /ledger` · `GET /calendar` · `GET /scorecard` · `GET|POST /trends` · `PATCH /trends/:id` · `GET /digest` · `POST /digest/email` (501 gated)

## 8. Verification status (evidence, not claims)

| Slice | Verified | How |
|---|---|---|
| 1 ledger/API | ✅ | E2E API run (ingest, caps 422, prediction immutability, ledger math) |
| 2 upload+ASR+editor | ✅ | Real WAV: 9 segments, word timings, speaker edit persisted, audit rows |
| 2.5 import + basic clips | ✅ | YouTube import 201 live (user link); Drive **E2E on user's real video**: import 11s byte-exact → transcribe `base` 194 segs/98s → suggest → export 43s, captions frame-checked |
| 3 proper | ✅ | Hook dedupe (max sim 0.62 < 0.65 gate), variants, Rule-3 gate 422→force, posters, pack.json, 2-person split + talking-head crop via synthetic renders, face detection on real footage |
| 4 Script Studio | ✅ | draft→approve→disclosure→Piper WAV (10s)→voiceover export on real clip |
| 5 Video Studio | ✅/gated | scenes+character prompts, draft MP4 stitched w/ voiceover, **FLUX 501 gate verified; live generation untested (no key)** |
| 6 Review | ✅ | post 422 unapproved → approve → schedule → calendar → post 201; scorecard aggregates sane |
| 7 Radar/digest | ✅/gated | trend capture→link→digest stats/body correct; **email 501 gate verified; live SES send unwired** |
| Caption Studio | ✅ | 29 s test source (licensed Mixkit footage + original Piper narration) → Whisper `base` 9 segments/word timings → suggest window 2.6–18.3 s Rule 3 pass → Signal Impact/Bebas Neue export 15.7 s 1080×1920 H.264/AAC (7.3 MB); frames confirm moving Signal accent. Geist + Instrument Serif italic smoke renders also passed; `captions.srt` round-trips; downloads served as attachments. Local dev evidence: `ep-eec10cea` / `clip-50d4d8eb` (media under gitignored `data/uploads` + `data/exports`) |
| Test gate | ✅ | `npm test` — Vitest 5.1.2, 6 files / 35 tests, ~0.5 s; failures demonstrated during development (SRT separator + speaker-digit bugs fixed) |
| CI | ✅ green | `.github/workflows/ci.yml` ran successfully on GitHub for commit `39cce93` (2026-12-30): `npm ci → typecheck → test → build`; branch protection still manual |
| Docker image | ✅ local x64 | Multi-stage build completed (`hukora:test`). Container `/api/health` = clean seed; `/ops/unlock` + upload → Whisper base (10 segments) → suggest → export (`7207 KB`) passed inside container; Piper 1.9.3 and faster-whisper/cv2 imports passed. ARM64 wheels verified; Oracle build/deploy not run (signup blocked) |
| Fly UI preview | ✅ live (2026-12-30) | https://tryhukora.xyz (also www + hukora-ui.fly.dev) — one 512 MB Machine in `lhr`, checks passing, 208 MB image. Live smoke: pages 200; APIs 401 without PIN and 200 after `/ops` unlock; health seeds 1/3/20/14. Image has no FFmpeg/Python (media actions unavailable by design). Domain is registered at Spaceship; both Fly certs Issued; HTTP→HTTPS redirect, pages, PIN gate, and APIs verified on apex + www (2026-12-30 15:43 UTC). Cost ~$3.70/mo estimate |
| Oracle deploy | ⏸ not pursued | Oracle signup was blocked. `deploy/oracle/README.md` + `setup.sh` + compose/Caddy remain as a fallback for any Ubuntu Docker host; the chosen full-stack target is a DigitalOcean Droplet later |
| Production build | ✅ | `next build` exit 0 (2026-12-30 after Docker/TypeScript move); server runs `next start` |

Re-verify after changes: `npm run typecheck && npm test && npm run build`, then smoke `/api/health`, `/app/scorecard`, `/app/radar` (200s), and one pipeline touch per changed slice (see `prompts.md` P2).

## 9. Known issues & caveats (read before debugging)

- **YouTube source bytes are intentionally unavailable:** links are metadata-only (Rule 2). Official YouTube Data API/OAuth does not expose raw video downloads; no yt-dlp/scraper/downloader is permitted. The only path to clips is the owner's original file — export it from YouTube Studio (where available) or Drive, then upload/attach with rights. `transcribe`/`export` return 422 `upload_required` for link-only episodes. Do not interpret `YOUTUBE_API_KEY` as permission to download.
- **Caption Studio timing:** word-pop needs ASR word timings (`transcriptSegments[].words`). SRT/paste transcripts have none and render with the selected style's fade/static mode (no invented timings). The web preview approximates the burn-in; the MP4 is authoritative. `captions.srt` is plain text; animated styling lives in the MP4 + `captions.ass`.
- **AI provider keys are planned:** `DEEPSEEK_API_KEY` and `ANTHROPIC_API_KEY` are documented placeholders only; no route/adapter reads them yet. Add them when the AI adapter slice starts and keep them server-side.
- **Whisper loader quirk:** `lib/asr_whisper.py` loads WAV via stdlib `wave`→numpy (PyAV in the venv is broken/skewed — do not "simplify" back to `decode_audio`).
- **Speakers:** always `"Speaker 1"` until diarization adapter exists; operator relabels in editor.
- **Voiceover length:** TTS audio is trimmed/padded to clip duration at export (`apad`+`atrim`); a short script leaves silence after narration — lengthen script for full coverage.
- **Rule 4 trigger** verified at unit level + null-path live; no posted clip has yet tripped ≥50% overlap in real data.
- **Talking-head/two-person E2E** proven via synthetic renders + detector on stock footage; needs one real sample in each format for final sign-off.
- **Jobs are in-process:** a server restart orphans `running` jobs (mark failed + re-run — seen once when the sandbox wedged under Whisper load; the 4 GB box handles `base` fine).
- **Single-writer store:** concurrent server instances will clobber each other. Exactly one server process per store file until Postgres.
- **Fly preview is not the full app:** `hukora-ui` is a Node-only preview with an ephemeral JSON store; upload/transcribe/export/voiceover/FLUX/imports fail there. It is for showing the UI, not production work (§10, `deploy/fly/README.md`).
- **Sandbox ≠ production:** this workspace runs on a dev sandbox host. The only hosted surface is the Node-only Fly UI preview (ephemeral, no media pipeline; §10). The production full-stack route is a DigitalOcean Droplet with the existing Docker Compose/Caddy image later; Oracle signup was blocked and its runbook is retained as a fallback. Secrets live only in `.env.local` locally and the server's git-ignored `.env`.

## 10. Deployment plan

- **Phase 0 (now):** **Fly.io UI preview** live at https://tryhukora.xyz (also www + hukora-ui.fly.dev) — one always-on `shared-cpu-1x` / 512 MB Machine in `lhr`, no volume, Node-only `Dockerfile.ui` (no Python/FFmpeg/Whisper/Piper). Sample-data screens work; live read screens work after the `/ops` PIN unlock; media actions fail by design. Store is ephemeral. Operator PIN is a Fly secret. Estimated cost ~$3.70/mo. See `deploy/fly/README.md`.
- **Phase 1 (later):** **DigitalOcean Droplet** — Ubuntu 24.04, Basic 2 vCPU / 4 GB (London or Frankfurt; $24/mo at 2026 pricing), running the full `Dockerfile` + `docker-compose.yml` + Caddy stack with persistent `/opt/hukora/data`, HTTPS for `tryhukora.xyz`, and daily off-box `data/` backup. Deploy the full app together, not UI-on-Fly + API-on-DO (the UI calls relative `/api` paths). Oracle Always Free is not available (signup blocked); `deploy/oracle/` remains as a fallback.
- **Phase 2 (proper AWS, 1–2 weeks):** EC2 (app+worker split) · **RDS Postgres** (swap `store.ts` impl behind the same seam; migrate JSON→PG once, idempotent script) · **S3** for `data/uploads`+`data/exports` (`uploadsRoot()`/`exportsRoot()` are the seams) · **SQS + worker** for transcribe/export/voiceover/studio jobs · **Secrets Manager** for all keys · CloudWatch logs · budget alerts **$25/$50/$75** · Bedrock Claude (IAM role; draw on AWS community credit first) + DeepSeek behind provider adapters; model names/prices in config only. Wire SES with `AWS_SES_FROM`.
- **Phase 3 (scale, when revenue proves it):** ALB + autoscaled workers, CDN in front of S3 exports, read replicas only if metrics demand. No Kubernetes, no always-on GPU (per master-plan cost target).

## 11. Cost estimate — first 3 months

Ranges are planning estimates (us-east on-demand ballpark, 2026) — **verify current AWS pricing at deploy time.** FLUX $0.04/still and Transcribe $0.024/min are list-price knowns; LLM lines are volume-dependent with caps/alerts as the control. DeepSeek/Claude lines are **planned** (no AI adapter is wired yet; see `.env.example`). The live **Fly.io UI preview** costs about **$3.70/month** at list rates (one shared-cpu-1x / 512 MB Machine, no volume). The planned **DigitalOcean Droplet** full stack is **$24/month** when started (2 vCPU / 4 GB at 2026 pricing). Oracle Always Free would be $0/month but signup was blocked, so it is not the current path. The paid rows below cover later full-stack growth and AWS (Phase 2).

| Line | Phase 1 lean (single box, JSON) | Phase 2 recommended (EC2+RDS+S3) |
|---|---:|---:|
| Compute (2 vCPU/4 GB) | $20–35/mo | $30–45/mo |
| RDS Postgres (db.t4g.micro, 20 GB) | — | $13–16/mo |
| S3 + requests + transfer | $1–3/mo | $2–6/mo |
| Secrets Manager / CloudWatch | $0–1/mo | $2–4/mo |
| Domain (tryhukora.xyz, amortized) | ~$1/mo | ~$1/mo |
| SES digest email | $0 (gated/preview) | ~$0 |
| **Infra subtotal** | **~$22–40/mo** | **~$48–72/mo** |
| ASR (self-hosted Whisper = $0 marginal; or Amazon Transcribe 600 min/mo) | $0 (≤$15 alt.) | $0 (≤$15 alt.) |
| DeepSeek (tagging/drafts) | $1–5/mo | $1–5/mo |
| Claude via Bedrock (metered; AWS credit first) | $0–20/mo capped | $0–20/mo capped |
| FLUX stills (e.g. 100/mo) | $0–4/mo | $0–4/mo |
| **AI/services subtotal** | **~$1–44/mo** | **~$1–44/mo** |
| **3-month total** | **≈ $70–250** | **≈ $150–350** |
| One-off video-gen credit (only if exercised) | +~$65 | +~$65 |

Offset: DFY target 3 × $300/mo = **$900/mo** covers the recommended tier ~13× over. Running cost target from the master plan: **≤ $60/mo excluding video generation** — Phase 1 lean sits inside it; Phase 2 brushes it and is justified only once posting volume/revenue lands. Budget alerts at $25/$50/$75 from day one; hard caps per video/day/month on every paid action (estimate shown before, actual logged after — never pay twice on retry: jobs carry idempotency via clip/job ids).

## 12. Roadmap — immediate next steps (ordered)

1. **Full-stack hosting later** — `tryhukora.xyz` is live on the Fly preview (apex + www; certs Issued; see `deploy/fly/README.md`). When ready, create the DigitalOcean Droplet and deploy the full Docker/Compose stack with Caddy, then repoint DNS. Oracle runbook remains a fallback (signup was blocked).
2. **CI gate + branch protection** (workflow runs and the first GitHub CI run is green; enable branch protection with the CI check required) — P0 hygiene. [prompts.md P7]
3. **Keys sprint** (operator): add `YOUTUBE_API_KEY`, `DEEPSEEK_API_KEY`/`ANTHROPIC_API_KEY` (planned adapters), Drive OAuth trio, `BFL_API_KEY`, and `VIMEO_ACCESS_TOKEN` to the deployment `.env`; test one integration at a time following §5 and P5. YouTube stays metadata/results-only — no downloader. [P5]
4. **AI provider adapter slice** (DeepSeek + Claude behind `lib/ai.ts` or similar), key-gated 501s, verify current official docs/prices first; use for script/copy assistance, show estimated cost before and actual after. **Planned, not wired.**
5. **Real posting loop**: import a fresh real episode (Drive regression or owner upload), approve+schedule clips, post manually, enter/pull day-1/3/7 results, watch scorecard move. This is the product proof.
6. **Diarization adapter** (pyannote or WhisperX) behind `asr.ts`'s speaker field.
7. **Phase 2** Postgres/S3/SQS migration when posting volume makes the JSON store or local disk the bottleneck.
8. Feature backlog (only after the loop is proven with real posts): thumbnail/title lab, comment planner, dubbing — all currently **locked per master plan** (show as locked, don't build).

## 13. Working agreement (for any agent continuing this repo)

Adapted from Master Prompt §10 + top-tier-repo-scaffold DoD:
1. Before each slice: short plan + files changed + expected cost + needs from operator. One slice at a time; test with a real file; show result; wait for approval.
2. Verify current official API docs before integrating (never guess parameters/prices). Match the error-gate pattern (501 with setup steps) for key-gated features.
3. Gates that must pass: `npm run typecheck`, `npm test`, **and** `npm run build` + live smoke of touched paths. A gate that cannot fail is not a gate — no placeholder tests, no skipped-forever suites.
4. Docs must be true: update README/HANDOVER in the same change; label planned work as planned.
5. Secrets server-side only; show estimated cost before paid actions and actual after; respect per-job caps; generated files to durable storage immediately (today: `data/exports|uploads`).
6. Rights/originality/approval rules (§1) are product requirements, not suggestions — when a shortcut violates one, stop and surface it.
