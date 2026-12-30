# Hukora — Agent Prompts

Copy-paste prompts for continuing the build with any coding agent (Claude Code, Cursor, etc.).
Each prompt assumes the agent reads `HANDOVER.md` + `AGENTS.md` first, works in `hukora-web/`,
and keeps the repo's existing patterns (JSON-store seam, fail-closed key gates, `lib/` adapters,
`server-http.ts` helpers). Run `npm run typecheck && npm test && npm run build` before claiming done.

> **Status note (2026-12-29):** the local handover is set up, the operator pushed the first commit, Caption Studio (word-animated captions + bundled fonts) is live, the Vitest gate exists (35 tests), and the CI workflow is in the repo. P0's "propose the first slice" list is therefore historical; do not re-add the test runner or workflow. Use P2 to re-verify and P3 only to extend the suite. YouTube links remain metadata-only — never add a downloader.

---

## P0 — Start here (fresh local setup, slim handover 2026-12-29)

> Paste this as your first message to your local agent. It assumes you just downloaded the slimmed workspace (~18 MB).

You are taking over the Hukora app in this workspace (`hukora-web/`, with sibling `asr-runtime/`). Read these files in order before doing anything else: `hukora-web/HANDOVER.md`, `hukora-web/AGENTS.md`, then skim `hukora-web/README.md`. They are the source of truth for state, stack, patterns, and the seven standing rules (rights first · no ripping · original-value required · no mass production · human approval before posting · honest scores with reasons · licensed media only). Do not violate them; if a shortcut would, stop and surface it.

**Current state:** Slices 1–7 are built and were live-verified; production `next build` passed. The workspace was slimmed for handover (445 MB → ~18 MB): Whisper model caches, the Piper voice file, bundled FFmpeg, and the Drive test episode's media were removed as regenerable, and the store was reset — it reseeds the Ep.23–25 demo workspace (1 workspace / 3 episodes / 20 clips / 14 snapshots) on first boot. `.env.local` is included and already contains `GOOGLE_DRIVE_API_KEY` — it is git-ignored; never commit it, print it, or share it.

**Setup (do this first, report results before writing any feature code):**
1. `cd hukora-web && npm ci`
2. Python sidecar runtime: `python3 -m venv ../asr-runtime/.venv && ../asr-runtime/.venv/bin/pip install -r ../asr-runtime/runtime-requirements.txt`
3. Voiceover: `python3 -m pip install piper-tts` (system python, NOT the venv), and download any en_US *medium* Piper voice (`voice.onnx` + `.json`) to `../asr-runtime/piper/voice.onnx`.
4. FFmpeg: `apt install ffmpeg` / `brew install ffmpeg` (or drop a static build at `hukora-web/bin/ffmpeg.xz`).
5. Whisper models auto-download on first transcribe (~215 MB) — no setup needed.
6. Verify gates: `npm run typecheck` and `npm run build` (if the build OOMs, retry with `NODE_OPTIONS=--max-old-space-size=4096`). Then `npm run dev`, open http://localhost:3000, confirm `/api/health` shows the clean seed counts above and `/app/scorecard`, `/app/calendar`, `/app/radar` load. Report pass/fail per step. Do not fix unrelated issues during setup — just report.

**Then propose (don't start) the first work slice** in this priority order, with files-to-change + expected cost per API call, and wait for my approval:
1. Git hygiene: confirm `git status` clean setup (`.gitignore` already covers `.env.local`, `node_modules/`, `.next/`, `data/uploads/`, `data/exports/`, `asr-runtime/`); if no repo yet, `git init` + first commit; I'll provide the GitHub remote.
2. Regression re-run (needs a Drive link from me): import → transcribe → suggest → export one real video end-to-end and show me the exported MP4, poster, and `pack.json`.
3. Keys sprint per `prompts.md` P5 (Drive OAuth → FLUX stills → YouTube results → Vimeo), one integration at a time, following the fail-closed 501 pattern.
4. Vitest gate for pure libs per `prompts.md` P3.

**Working agreement:** one slice at a time; plan first, my approval, then code; test with a real file and show me the output file path + key lines; gates `npm run typecheck` + `npm run build` green before any "done" claim; restart the dev server after `.env.local` edits or store-schema changes (one server per store file); update `README.md` + `HANDOVER.md` in the same change and label planned work as planned; verify current official API docs before integrating anything — never guess parameters or prices; show estimated cost before paid actions and actual after.

---

## P1 — Master continuation prompt (what to paste first)

> You are continuing the Hukora app in this repo. Read `HANDOVER.md` and `AGENTS.md` fully first — they are the source of truth for state, stack, patterns, and the seven standing rules (rights first, no ripping, original value required, no mass production, human approval before posting, honest scores, licensed media only).
>
> Current state (2026-12-28): Slices 1–7 are built and live-tested; `next build` passes; production server runs `next start` on :3000. Stack: Next.js 15.3 App Router + React 19 + TypeScript + Tailwind 4; JSON file store (`data/hukora-store.json`, single writer); in-process jobs; FFmpeg static; faster-whisper `base` (CPU) via Python venv `../asr-runtime/.venv`; Piper TTS via system python3; OpenCV 4.10 for face crop. FLUX stills, SES email, Drive OAuth, Vimeo token, YouTube Data key are key-gated (fail-closed 501s) — do not fake them, follow the existing gate pattern.
>
> Work one slice at a time. Before coding, give a short plan: files to change, expected cost, what you need from me. Test with a real file, show the result (file/key lines), then stop for approval. Verify current official API docs before integrating anything — never guess parameters or prices. Update `README.md`/`HANDOVER.md` in the same change; label planned work as planned.
>
> Gates before "done": `npm run typecheck`, `npm test`, and `npm run build` green, plus a live smoke of every touched path. Restart the server after `.env.local` edits, store-schema changes, or external store edits (server caches the store in memory).

---

## P2 — Verify-anything smoke test

> Run the smoke suite against the running server and report pass/fail per line: `npm run typecheck` (exit 0), `npm test` (exit 0), `npm run build` (exit 0), `curl -s localhost:3000/api/health` (ok:true), HTTP 200 on `/app/scorecard`, `/app/calendar`, `/app/radar`. Then one pipeline touch: pick the newest episode in the store, run suggest-clips if it has none, and show the top clip's predicted vs actual retention from `/api/scorecard`. Do not fix anything — report only.

---

## P3 — Extend the real test gate (Vitest, pure libs first)

> The first Vitest gate is live (`npm test`, currently 35 tests covering `similarity`, `transcript`, `digest`, `script-studio` drafting, `clips-suggest`, and `captions`). Extend it with new real unit tests (no mocks of the code under test, no placeholder assertions) whenever a pure lib gains behavior. Every test must be able to fail — prove it by temporarily breaking one assertion during development (then revert). Keep the suite under 60s. Report: number of tests, runtime, and any bugs they surface. Update HANDOVER §4 scores honestly.

---

## P4 — Typed config + readiness endpoint

> Introduce `lib/config.ts`: typed, validated config read once at startup from env (keys listed in `.env.example`). Invalid/missing *required* values fail fast with a clear error; optional integration keys stay optional (features gate off with 501s as today). Migrate server-side reads (`process.env.X`) in `lib/` + routes to `config`. Then split health: `GET /api/health` = liveness (process up), `GET /api/health?ready=1` = readiness (ffmpeg resolvable, Whisper venv + model present, Piper voice present, key flags reported by name only — never values). Keep response shape backwards-compatible for `/ops`. Gates: typecheck + build + curl both endpoints.

---

## P5 — Keys sprint (operator-gated integrations)

> Work through the key-gated integrations one at a time, in this order, stopping after each successful live test:
> 1. **Drive OAuth**: with `GOOGLE_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN` set, test private-file import through the existing importer; confirm the API-key path still works unchanged.
> 2. **FLUX stills**: with `BFL_API_KEY` set, run Video Studio `generate` on the clip with `characterPrompt` already set; show per-image cost ($0.04) before and actual after; download signed URLs immediately into `data/exports/<clipId>/`; stitch + verify frames visually.
> 3. **YouTube results**: with `YOUTUBE_API_KEY`, pull results for a posted clip via the existing results route; compare with manual entry.
> 4. **Vimeo**: with `VIMEO_ACCESS_TOKEN`, import an owned video via the existing importer (never from a public URL scrape).
> Follow the existing fail-closed pattern for any key still missing (501 + setup steps + what's blocked). Never print key values in logs, errors, or commits.

---

## P6 — Diarization adapter

> Add speaker diarization behind the existing `speaker` field. Options to evaluate against current official docs: pyannote.audio (local, needs HF token + model) or WhisperX. Keep faster-whisper as fallback when diarization is unavailable. Requirements: transcript segments get real `Speaker N` labels without breaking the editor's relabel PATCH or persisted edits; re-transcribing an episode must not destroy operator corrections (flag manual edits and preserve them). Test on the Drive episode (`ep-4e33bc74` audio already extracted) and compare segment/speaker counts before vs after. Report accuracy caveats honestly — words may shift slightly; show a diff sample.

---

## P7 — CI + git hygiene (P0)

> The CI workflow exists at `.github/workflows/ci.yml` and mirrors the local gates: `npm ci` → `npm run typecheck` → `npm test` → `npm run build`. Push it, confirm it passes, then enable branch protection with the CI check required. CI must fail if typecheck, tests or build fails — no `continue-on-error`, no skipped steps. Add/verify `.gitignore` covers `.env.local`, `node_modules/`, `.next/`, `data/uploads/`, `data/exports/`, `asr-runtime/`. Verify `git ls-files` shows no secrets or media. Do not deploy from CI yet — Phase 1 deploy is separate (HANDOVER §10).

---

## P8 — Phase 2 migration: JSON store → Postgres + S3 (when volume demands)

> Migrate persistence behind the existing seams without changing API shapes: implement `lib/store.ts` over Postgres (same exported functions: load/save, collections, `buildLedger`); move `data/uploads`/`data/exports` to S3 (seams: `uploadsRoot()`/`exportsRoot()`); write a one-time, idempotent JSON→PG import script and verify row counts match (`/api/health` counts, ledger totals) before cutover. Keep the JSON file as fallback behind an env switch until parity is proven for a week. External APIs (Drive/Vimeo/YouTube/FLUX/SES) stay behind their adapters; secrets move to Secrets Manager. Budget alerts $25/$50/$75. Deliverable: migration script + parity report + updated HANDOVER §10. Do not start this until posting volume makes the single-writer JSON store a real bottleneck — ask me first.

---

## P9 — Per-slice workflow (generic, reuse for every new slice)

> Slice goal: [describe]. Before coding: plan (files, cost, needs from me) and stop for approval. Implement in repo patterns: route validates + delegates to `lib/`; business rule in lib; persistence via `store.ts` only; external services via adapters; key-gated features fail closed with 501 + setup steps. Test with a real file end-to-end; show me the created file path + key output lines (job ids, sizes, scores). Gates: `npm run typecheck` + `npm test` + `npm run build` green; restart server if store/env changed. Update README changelog + HANDOVER status in the same change. If a shortcut would break a standing rule (rights, original value, approval, no-ripping), stop and surface it instead of working around it.

---

## Notes for the operator

- The agent should never need `.env.local` contents pasted into chat — set keys there yourself; the agent reads presence, not values.
- `npm run dev` hot-reloads route files, but **restart** after `.env.local` edits, store-schema changes, or manual `data/hukora-store.json` edits.
- Keep exactly **one** server process per store file (single-writer JSON).
- Real-file tests beat synthetic ones: the Drive episode (`ep-4e33bc74`) is the canonical regression sample.
