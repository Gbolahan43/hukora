# AGENTS.md — agent contract

_Applies to any coding agent working in this repo. Human-readable state: `HANDOVER.md`. Paste-ready prompts: `prompts.md`. Changelog: `README.md`._

## Canonical commands

```bash
npm ci                      # install (lockfile committed)
npm run dev                 # dev server :3000
npm run build && npm run start   # production
npm run typecheck           # REQUIRED gate (tsc --noEmit, strict)
npm test                    # REQUIRED gate (Vitest: pure-lib tests)
docker compose up -d --build # full-stack Docker (VM/Droplet; see deploy/oracle/README.md)
fly deploy --config fly.toml --ha=false --remote-only -a hukora-ui  # Node-only Fly UI preview
```

**Hosted preview:** the Fly app `hukora-ui` runs `Dockerfile.ui` (Node only, ephemeral JSON store, PIN-gated APIs, no Python/FFmpeg). It is for showing the UI, not the media pipeline; the full stack is `Dockerfile` + `docker-compose.yml` for a VM/Droplet (`deploy/fly/README.md`).

Python runtime (sibling dir `../asr-runtime/`): `.venv/bin/pip install faster-whisper==1.2.1 numpy opencv-python-headless==4.10.0.84`; Piper via **system** `python3 -m pip install piper-tts` (venv python lacks it). Pins: `runtime-requirements.txt`.

## Architecture rules (enforceable)

1. **Routes validate + delegate.** `app/api/**` handlers parse input, call `lib/`, return JSON. No business logic, file IO, or external API calls inline in routes.
2. **Persistence only through `lib/store.ts`** (`getStore`/`saveStore`, atomic JSON at `data/hukora-store.json`). No other module reads/writes the store file. New fields: optional in `ledger-types.ts` + backfill in `store.load()` + seed default.
3. **External services behind adapters:** Drive/Vimeo/YouTube → `lib/importers.ts`/`lib/youtube.ts`; FLUX → `lib/flux.ts`; ASR → `lib/asr.ts`; TTS → `lib/script-studio.ts`; email → `lib/digest.ts` (SES-gated). Never call third-party APIs from components or routes directly.
4. **Import direction:** `app → lib`; `lib` never imports `app`; `components` never import server-only `lib` (store, fs, secrets). Shared request helpers live in `lib/server-http.ts` (Next route-export constraint: no non-handler exports from route files).
5. **Secrets server-side only.** Keys from `process.env` in server code; never `NEXT_PUBLIC_`, never serialized into responses/logs, never committed (`.env.local` is git-ignored). Key-gated features fail closed: HTTP 501 with setup steps = the required pattern.
6. **Single writer.** One server process per store file. Never edit `data/hukora-store.json` while the server runs; restart after schema/env/store changes (store is cached in memory).

## Product rules (non-negotiable)

Rights first (no rights = no render) · no ripping (official APIs + user uploads only; **never yt-dlp/scrapers/downloader services**; YouTube/Vimeo links = metadata only) · original value required per Short (Rule 3 gate) · similarity warning on near-duplicates (Rule 4) · human approval before posting (Rule 5) · predictions immutable and logged before posting · honest scores with reasons; never promise views · licensed media only + AI-disclosure flag for realistic synthetic content.

## Feature recipe (one vertical slice)

1. Types in `lib/ledger-types.ts` (optional fields) → store backfill/seed → lib use-case → adapter if external → route (validate + delegate) → UI in existing shell/editor patterns → tests/smoke with a real file.
2. Key-gated features: adapter returns typed "not configured" error → route maps to 501 JSON `{error, code, needs, envVars}` (see `flux_not_configured`, `ses_not_configured`).
3. Paid actions: show estimated cost before, log actual after; per-job caps; no double-pay on retry (job/clip ids are idempotency keys).

## Definition of done

- [ ] `npm run typecheck` exit 0, `npm test` exit 0, **and** `npm run build` exit 0 (gates must be able to fail — no placeholder tests, no skipped suites counted as coverage)
- [ ] Live smoke of every touched path (API response or UI screenshot), real-file test where media is involved
- [ ] Server restarted if `.env.local`/store/schema changed
- [ ] `README.md` changelog + `HANDOVER.md` status updated in the same change; planned work labeled planned
- [ ] No secrets, media, or `data/uploads|exports` committed; estimated-vs-actual cost reported for paid calls

## Boundaries

- Do not introduce a second persistence mechanism, queue, or service without operator approval (Phase 2 plan: `HANDOVER.md` §10).
- Do not "simplify" `lib/asr_whisper.py` back to PyAV `decode_audio` (broken in venv; stdlib `wave` path is deliberate).
- Piper flag is `-f <out.wav>` (not `-o`); use `spawn`+stdin (Node `execFile` typings reject `input`) — see `lib/script-studio.ts`.
- OpenCV is pinned 4.10 (`opencv-python-headless==4.10.0.84`); 5.x removed `CascadeClassifier`. `lib/face_crop.py` must never raise (prints `null` on any failure → center-crop fallback).
- `streamToFile(res: Response, …)` in `lib/importers.ts` takes the **Response**, not `res.body`.
