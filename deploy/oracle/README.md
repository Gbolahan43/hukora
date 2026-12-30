# Hukora on Oracle Cloud Always Free

Goal: a **permanent, always-on Hukora** on Oracle’s Always Free Ampere ARM VM for
$0/month, with the same Next.js + FFmpeg + Python/Whisper/Piper stack as local
development. No Vercel rewrite, no managed database, no external object store.

Oracle’s current Always Free compute allowance (checked December 2026) is the
equivalent of **2 OCPU / 12 GB RAM** on `VM.Standard.A1.Flex`, plus **200 GB**
of Block Volume storage (boot + data volumes combined). Oracle reduced this
from 4 OCPU / 24 GB in June 2026; select **2 OCPU / 12 GB**, not 4 / 24.

> Oracle requires a real credit/debit card for identity verification and
> permits one Free Trial/Always Free account per person. Don’t create a second
> account to get more free capacity. The US$300 trial credit lasts 30 days;
> Always Free resources remain free after that as long as you stay within the
> limits.

## 1. Create the Oracle account

1. Go to <https://www.oracle.com/cloud/free/> and click **Start for free**.
2. Verify your email and phone, then set a strong password.
3. Choose your **home region** deliberately — it cannot be changed later.
   - For Nigeria, choose **South Africa Central (Johannesburg)** (`af-johannesburg-1`). It is Oracle’s established African region and closest to Lagos.
   - If you prefer an EMEA region, London/Frankfurt also work, but JNB is the latency choice.
4. Enter identity/billing details. Oracle requires a normal credit or debit card for verification. Prepaid/virtual cards are commonly rejected.
5. Finish signup and wait for the tenancy to provision. Sign in at <https://cloud.oracle.com>.
6. Enable **MFA** on your Oracle account before doing anything else.
7. Do **not** upgrade to Pay As You Go yet, and do not create paid-shape resources.

## 2. Create the Hukora VM

Use the Console: **Compute → Instances → Create instance**.

- **Name:** `hukora`
- **Image:** Canonical **Ubuntu 24.04** (aarch64 / ARM)
- **Shape:** **Ampere → VM.Standard.A1.Flex**, **2 OCPU / 12 GB RAM**
- **Boot volume:** **100 GB** (within the 200 GB Always Free storage allowance)
- **Networking:** Create/select a public VCN and public subnet; assign a
  **public IPv4 address**. Keep the default VCN wizard if you are unsure.
- **SSH keys:** upload a public key. On your Windows machine:

  ```powershell
  ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\hukora_oracle" -C "hukora-oracle"
  Get-Content "$env:USERPROFILE\.ssh\hukora_oracle.pub"
  ```

  Paste the `ssh-ed25519 ...` line into Oracle. Keep the private key at
  `%USERPROFILE%\.ssh\hukora_oracle`; never send it in chat.

- Make sure the instance shows **Always Free eligible** / stays within the free
  shape. The JNB availability domain can report **“Out of host capacity”** for
  Ampere. Retry later or at a quieter time; do **not** switch to a paid shape to
  work around it.

After it reaches **Running**, copy the instance’s **Public IP address**.

## 3. Open the network and firewall

Two separate layers must allow HTTP/HTTPS.

### A. OCI network (Console)

In the VCN’s **Security List** (or the instance’s NSG), add ingress rules:

| Source | Protocol | Destination port | Purpose |
|---|---|---|---|
| `0.0.0.0/0` | TCP | 80 | HTTP → Caddy / Let’s Encrypt |
| `0.0.0.0/0` | TCP | 443 | HTTPS |
| your public IP /32 | TCP | 22 | SSH only |

Do **not** open port 3000 to the internet. Caddy is the only public entry point.

### B. Host firewall

Oracle’s Ubuntu image has a restrictive `iptables` `INPUT` chain that can block
80/443 even when the security list is open. `deploy/oracle/setup.sh` opens and
persists them. You can verify after running it:

```bash
sudo iptables -L INPUT -n --line-numbers
```

## 4. SSH in and clone the repo

From PowerShell on your Windows machine:

```powershell
ssh -i "$env:USERPROFILE\.ssh\hukora_oracle" ubuntu@<PUBLIC_IP>
```

On the VM:

```bash
sudo apt-get update
sudo apt-get install -y git
sudo mkdir -p /opt/hukora
sudo chown "$USER:$USER" /opt/hukora
git clone https://github.com/Gbolahan43/hukora.git /opt/hukora/app
cd /opt/hukora/app
```

The clone runs as `ubuntu`, not root, so you can edit `.env` in the repo
directory without permission errors.

The repository is public at the time of writing. If you make it private later,
add a read-only GitHub deploy key or clone with a fine-grained token; do not put
a token in the repo or in `fly.toml`/compose.

## 5. Bootstrap Docker + host firewall + data directory

```bash
cd /opt/hukora/app
sudo bash deploy/oracle/setup.sh
```

Then log out and back in so the new `docker` group membership applies.

The script installs Docker Engine + Compose, opens host ports 80/443 with
`iptables` and saves them with `netfilter-persistent`, and creates
`/opt/hukora/data` owned by UID 1000 (the container’s `node` user).

## 6. Configure secrets and domain

```bash
cd /opt/hukora/app
cp .env.example .env
chmod 600 .env
nano .env
```

Required:

- `HUKORA_DOMAIN` — no `https://`, no trailing slash:
  - you own a domain: `hukora.example.com`, with an **A record** pointing to the VM’s public IPv4; or
  - no domain yet: `<PUBLIC_IP>.sslip.io` (for example `203.0.113.10.sslip.io`). Caddy will get a certificate automatically; `sslip.io` is test-grade and not a production brand.
- `HUKORA_OPERATOR_PIN` — a strong random PIN. Compose refuses to start without it.
- Any API keys you have: `GOOGLE_DRIVE_API_KEY`, `YOUTUBE_API_KEY`, `BFL_API_KEY`, `VIMEO_ACCESS_TOKEN`, DeepSeek/Claude keys, etc.

Leave the optional runtime path values blank in `.env`; Compose supplies the
Linux/container paths. Do **not** paste Windows paths here.

**Do not commit `.env`.** It is covered by `.gitignore` and `.dockerignore`.

If using a real domain, wait for its A record to resolve before starting Caddy.
If using `sslip.io`, no DNS action is needed.

## 7. Build and start

```bash
cd /opt/hukora/app
docker compose up -d --build
```

The first ARM build takes several minutes. It installs FFmpeg, Python 3,
Whisper/OpenCV, Piper TTS and the `en_US-lessac-medium` voice into the image.
Whisper models are **not** baked in; they download on first transcribe into
`HF_HOME=/app/hukora-web/data/models`, which is on the persistent volume.

Watch:

```bash
docker compose ps
docker compose logs -f hukora
docker compose logs -f caddy
```

Smoke test:

```bash
curl -fsS https://<HUKORA_DOMAIN>/api/health
```

Expected clean first boot on a new volume:

```json
{"ok":true,"service":"hukora-api","counts":{"workspaces":1,"episodes":3,"clips":20,"snapshots":14}}
```

Then open `https://<HUKORA_DOMAIN>/ops` and `https://<HUKORA_DOMAIN>/app`.

## 8. First transcribe check

The first transcription downloads the Whisper `base` model (~215 MB) to the
volume. Upload a test video in `/ops`, transcribe it, then confirm jobs and
exports use the volume. The local test file used during development was a 29 s
licensed stock + synthetic-voice clip; use only owned/permitted media in
production.

## 9. Persistence, backups, updates

Persistent paths on the host:

- `/opt/hukora/data/hukora-store.json` — ledger/store
- `/opt/hukora/data/uploads/` — source media
- `/opt/hukora/data/exports/` — MP4, SRT/ASS, poster, packs, voiceover
- `/opt/hukora/data/models/` — Whisper cache

Backup with the app stopped for a consistent copy:

```bash
cd /opt/hukora/app
docker compose stop hukora
sudo tar czf /opt/hukora/hukora-data-$(date +%F).tgz -C /opt/hukora data
docker compose start hukora
```

Also enable an OCI boot-volume backup policy. The free tier includes a small
number of volume backups.

Update:

```bash
cd /opt/hukora/app
git pull --ff-only
docker compose up -d --build
```

One machine only: the JSON store is single-writer, and uploads/exports live on
a local disk. Do not clone this app onto multiple VMs against the same data.

## 10. Security and cost guardrails

- Set `HUKORA_OPERATOR_PIN`. It uses the `hk_operator` cookie and protects
  mutating `/api` routes; `/ops` renders its own PIN gate. The `/app` read pages
  are **not** PIN-protected. If the app holds real client data, put Caddy
  `basic_auth` or Cloudflare Access in front before sharing it widely.
- Limit SSH (22) to your IP; do not expose 3000 publicly.
- Keep `.env` at mode `600`; never commit it or paste keys into chat.
- Stay on the **Always Free** shapes and storage. The US$300 trial credit is
  temporary; after it expires, only Always Free resources remain free. Monitor
  Oracle Billing/Cost Analysis and avoid accidentally creating paid resources.
- `HUKORA_OPERATOR_PIN` is required by Compose; if it is missing, Compose exits
  with an explicit error instead of exposing an open deployment.
- The Oracle account card is for verification; keep the account on Always Free
  until you deliberately decide to pay for more capacity.

## If you need help

Once the VM exists, provide the **public IP** and the path to the local private
key (not the key contents) and we can run the SSH setup/deploy from the Windows
machine. Alternatively run the commands above on the VM and report `docker
compose ps` plus the health response.
