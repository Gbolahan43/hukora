# Hukora UI preview on Fly.io

- **Live domain:** <https://tryhukora.xyz> · <https://www.tryhukora.xyz> (Fly fallback: <https://hukora-ui.fly.dev>)
- **App:** `hukora-ui` · org `personal` · region `lhr` (London) · one always-on `shared-cpu-1x` Machine, 512 MB RAM
- **Image:** `Dockerfile.ui` (Node-only, ~208 MB) · **Fly config:** `fly.toml`
- **Data:** no volume; JSON store is recreated inside the container on each start
- **Domain:** `tryhukora.xyz` at Spaceship — apex and `www` live; Let's Encrypt certificates **Issued** (verified 2026-12-30)

This is a **UI preview**, not the production Hukora deployment. It runs the Next.js app and the JSON API from a Node image with **no Python, FFmpeg, Whisper, Piper, or OpenCV**. Media actions fail by design. The full app stays in `Dockerfile` + `docker-compose.yml` for the later DigitalOcean Droplet.

## What works in the preview

| Surface | Preview behavior |
|---|---|
| Landing `/` | Works (static). |
| Review `/app`, Learn, DFY, Settings | Work from sample data; no backend needed. |
| Projects `/app/projects` | Sample project grid works. Live workspaces/episodes appear after the operator PIN is unlocked. |
| Scorecard, Calendar, Radar | Call the live `/api` routes; work after unlocking at `/ops` in that browser. |
| `/ops`, `/app/episodes/[id]` | Pages load, but upload, transcribe, suggest, export, voiceover, FLUX, and Drive/Vimeo/YouTube imports fail — the Node-only image lacks the media tooling. |
| Data | Ephemeral. Do not treat preview edits or results as durable. |

### Operator PIN

The API gate is active (`HUKORA_OPERATOR_PIN` is a Fly secret, not in this repo). `/api/health`, `/api/ops/status`, and `/api/ops/unlock` stay public; other `/api/*` calls return **401** without the session cookie. Sample-data screens still render without unlocking.

- Unlock at <https://tryhukora.xyz/ops>; the session is per browser.
- Rotate the PIN (this restarts the Machine and clears the ephemeral store):

  ```bash
  fly secrets set HUKORA_OPERATOR_PIN='<new-strong-pin>' -a hukora-ui
  ```

Do not paste the PIN, API keys, or tokens into the repo or docs.

## Deploy / update

Prerequisites: `flyctl` authenticated with access to the `personal` org. The app already exists with a shared IPv4 and an IPv6 address allocated.

```bash
# One-time setup (already done):
#   fly apps create hukora-ui --org personal
#   fly ips allocate-v4 --shared -a hukora-ui
#   fly ips allocate-v6 -a hukora-ui
#   fly secrets set HUKORA_OPERATOR_PIN='<strong-pin>' -a hukora-ui

fly deploy --config fly.toml --ha=false --remote-only -a hukora-ui
fly status -a hukora-ui
fly logs -a hukora-ui
```

Smoke test:

```bash
curl -fsS https://tryhukora.xyz/api/health
```

Expected: `ok: true`, seed counts `1 workspace / 3 episodes / 20 clips / 14 snapshots`, and `operatorPinRequired: true`.

### Verified (2026-12-30)

- Fly release created one Machine (`829423b7990348`), checks passing; image 208 MB.
- Custom domain (verified 2026-12-30 15:43 UTC): public DNS resolves both `tryhukora.xyz` and `www.tryhukora.xyz` to the Fly shared IPv4/IPv6; Fly certificates are **Issued** (Let's Encrypt); HTTP redirects 301 to HTTPS.
- Live smoke (Fly hostname and both `tryhukora.xyz`/`www`): `/`, `/app`, `/app/projects`, `/app/scorecard`, `/app/calendar`, `/app/radar`, and `/ops` returned 200; `/api/workspaces` was 401 before unlock and 200 after; `/api/episodes`, `/api/scorecard`, `/api/calendar`, and `/api/digest` returned 200 after unlock.
- Local lightweight container: health seeded clean; `/ops/unlock` + authed APIs passed; no `ffmpeg` or `python3` in the image.

### Cost

One always-on `shared-cpu-1x` / 512 MB Machine in `lhr`, no volume. Fly list rates give a rough **$3.70/month** (billed per second; actual amount appears on the Fly invoice). Shared IPv4 + IPv6 are included; the first 10 single-hostname certificates are free. The `personal` org is on the **Developer** plan, not Fly Free, so this is billable. See [Fly resource pricing](https://fly.io/docs/about/pricing/).

## Domain: tryhukora.xyz

**Status (2026-12-30 15:43 UTC): live.** The domain is registered at **Spaceship** with nameservers `launch1.spaceship.net` / `launch2.spaceship.net`. The records below are set for both apex and `www`; public DNS resolves to the Fly IPs, both Fly certificates are **Issued** (Let's Encrypt), and `https://tryhukora.xyz` + `https://www.tryhukora.xyz` pass the health, page, PIN, and API smoke checks. New-domain delegation took roughly 40 minutes to propagate; no DNS changes were needed after the records were set.

Records (already configured; keep for reference or when migrating to DigitalOcean):

| Type | Name | Value |
|---|---|---|
| A | `@` (apex) | `66.241.125.92` |
| AAAA | `@` (apex) | `2a09:8280:1::27a:64a4:0` |
| A | `www` | `66.241.125.92` |
| AAAA | `www` | `2a09:8280:1::27a:64a4:0` |

For `www`, an equivalent alternative is `CNAME www -> pzz82rk.hukora-ui.fly.dev` (use either the A/AAAA pair **or** the CNAME). An apex CNAME only works if the DNS provider supports ALIAS/ANAME/CNAME flattening; otherwise use A/AAAA.

All of the checks below currently pass. If DNS is ever moved behind a CDN/proxy, start with **proxy off** (DNS only) so Fly can validate the certificates, or add the ownership TXT records below.

```bash
fly certs check tryhukora.xyz -a hukora-ui
fly certs check www.tryhukora.xyz -a hukora-ui
curl -fsS https://tryhukora.xyz/api/health
```

Optional records: add the ownership TXT records below only if you route through a CDN/proxy or don't use IPv6. The ACME challenge CNAMEs are only needed to issue certificates before traffic is pointed at Fly.

| Type | Name | Value | When |
|---|---|---|---|
| TXT | `_fly-ownership.tryhukora.xyz` | `app-pzz82rk` | CDN/proxy or no IPv6 |
| TXT | `_fly-ownership.www.tryhukora.xyz` | `app-pzz82rk` | CDN/proxy or no IPv6 |
| CNAME | `_acme-challenge.tryhukora.xyz` | `tryhukora.xyz.pzz82rk.flydns.net.` | Issue cert before routing traffic |
| CNAME | `_acme-challenge.www.tryhukora.xyz` | `www.tryhukora.xyz.pzz82rk.flydns.net.` | Issue cert before routing traffic |

## Later: full stack on DigitalOcean

This preview intentionally does not split the UI from the media backend. The UI calls **relative** `/api/...` paths; there is no API base-URL setting, so do not keep the UI on Fly while pointing a DigitalOcean backend at it without adding a proxy or refactoring the API calls.

When the persistent full stack is needed:

1. Create an Ubuntu 24.04 Droplet (Basic, 2 vCPU / 4 GB) in London or Frankfurt; $24/month at the time checked.
2. Deploy the full `Dockerfile` + `docker-compose.yml` + Caddy stack (`deploy/oracle/README.md` documents the Docker/Caddy steps; the VM parts apply to any Ubuntu host). Set `HUKORA_DOMAIN=tryhukora.xyz` and a strong `HUKORA_OPERATOR_PIN` in `.env`.
3. Point the `tryhukora.xyz` / `www` DNS records at the Droplet's public IP; Caddy will issue TLS. The Fly certificate will stop being used.
4. Retire the preview (`fly apps destroy hukora-ui`, destructive) once it is no longer needed, to stop the ~$3.70/month charge.
