#!/usr/bin/env bash
# Reproduce the REA install in this workspace (Node 24 vendored + rea-agents 7.2.0).
# Sandbox quirk: /home/user/.config is a root-owned FILE, so REA config must
# live under XDG_CONFIG_HOME=/home/user/rea-mcp/.config.
set -euo pipefail

WS="${HOME}/rea-mcp"
NODE_DIR="${HOME}/node24"
NODE_VER="v24.24.0"
REA_VER="7.2.0"

mkdir -p "$WS/.config"

if [ ! -x "$NODE_DIR/bin/node" ]; then
  echo ">> Downloading Node $NODE_VER"
  TMP="$(mktemp -d)"
  curl -fsSL -o "$TMP/node.tar.xz" "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-x64.tar.xz"
  mkdir -p "$NODE_DIR"
  tar -xJf "$TMP/node.tar.xz" -C "$NODE_DIR" --strip-components=1
  rm -rf "$TMP"
fi

export PATH="$NODE_DIR/bin:$PATH"
export XDG_CONFIG_HOME="$WS/.config"

echo ">> Node $(node --version) / npm $(npm --version)"
echo ">> Installing rea-agents@$REA_VER (global, prefix=$NODE_DIR)"
npm install -g "rea-agents@$REA_VER"
rea --version

echo ">> Doctor (audit-wide; provider warnings are expected until Ghidra/JADX are added)"
rea doctor --json | head -c 600 || true
echo
echo "Done. MCP config: $WS/mcp.json · Docs: $WS/README.md"
