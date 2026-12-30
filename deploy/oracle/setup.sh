#!/usr/bin/env bash
# Hukora Oracle Cloud bootstrap — run on Ubuntu 24.04 (Ampere/ARM) as root.
# Installs Docker + Compose, opens ports 80/443 in BOTH the OCI security list
# (manual, separate) and the host iptables, and creates the persistent data dir.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo: sudo bash deploy/oracle/setup.sh" >&2
  exit 1
fi

TARGET_USER="${SUDO_USER:-ubuntu}"
export DEBIAN_FRONTEND=noninteractive

echo "==> Base packages"
apt-get update
apt-get install -y ca-certificates curl gnupg git iptables-persistent

echo "==> Host firewall (OCI Ubuntu images block 80/443 by default)"
iptables -I INPUT -p tcp --dport 80 -j ACCEPT
iptables -I INPUT -p tcp --dport 443 -j ACCEPT
netfilter-persistent save

echo "==> Docker Engine + Compose for $(dpkg --print-architecture)"
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
usermod -aG docker "$TARGET_USER"

echo "==> Persistent Hukora data directory"
mkdir -p /opt/hukora/data
chown 1000:1000 /opt/hukora/data

cat <<'EOF'

Setup done. Next:
  1) Log out and back in so the docker group applies.
  2) cd /opt/hukora/app
  3) cp .env.example .env && nano .env
       - set HUKORA_DOMAIN
       - set HUKORA_OPERATOR_PIN
       - add any API keys
  4) docker compose up -d --build
  5) docker compose ps
  6) Open https://<HUKORA_DOMAIN>/api/health

OCI: in the VCN security list (or NSG) allow inbound TCP 80 and 443 from
0.0.0.0/0, and keep TCP 22 limited to your own IP. The host iptables side
was opened above; the OCI network side is separate and must be opened there.

The data directory is /opt/hukora/data (owned by container UID 1000).
Back it up before updates. Never commit .env.
EOF
