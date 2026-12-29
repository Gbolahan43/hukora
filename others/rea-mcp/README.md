# REA — Reverse Engineer Anything (installed in this workspace)

MCP server + CLI for reverse-engineering software with an AI agent:
native binaries, JavaScript/Electron apps, .NET assemblies, websites,
Android APKs, firmware, WASM/EVM, network captures. Upstream:
https://github.com/morluto/rea · https://rea.tools · MIT licensed.

## What is installed here

| Piece | Location | Notes |
|---|---|---|
| Node.js 24.24.0 | `/home/user/node24/` | Vendored (sandbox Node 20 is below REA's floor: 22.19+ / 24.11+ / 26+; 23/25 unsupported) |
| rea-agents 7.2.0 | global prefix inside `/home/user/node24` | `rea` CLI + `rea mcp` stdio server |
| REA config | `/home/user/rea-mcp/.config/` | Via `XDG_CONFIG_HOME` (see quirk below) |
| Upstream source + skill | `/home/user/rea-mcp/rea-src/` | Shallow clone (docs, skill files) |
| Smoke-test sample | `/home/user/rea-sample/` | Tiny Express app used to verify JS analysis |

Verified working: `rea doctor` runs; MCP handshake OK
(`initialize` → server `rea 7.2.0`, `tools/list` → 288 tools);
`rea analyze-javascript-application` produces Evidence JSON.

## Sandbox quirk (important)

`/home/user/.config` is a root-owned **file**, not a directory, so REA's
default config path (`~/.config/rea/rea.json`) is unreadable. Always run
REA with:

```bash
export PATH=/home/user/node24/bin:$PATH
export XDG_CONFIG_HOME=/home/user/rea-mcp/.config
```

## MCP registration

For MCP clients that support a manual server list (Cursor, Claude Code,
VS Code, Windsurf, …), use `mcp.json` in this folder. On your own machine
the portable equivalent is:

```json
{
  "mcpServers": {
    "rea": { "command": "npx", "args": ["-y", "rea-agents@latest", "mcp"] }
  }
}
```

Or the guided setup (interactive; backs up config, asks before applying):

```bash
npx rea-agents setup
```

Then restart your agent and ask it e.g. *"Which module sends this
request? Show the evidence."*

## CLI cheat sheet

```bash
rea doctor --json                                   # integration audit
rea analyze /path/to/app                            # overview of an app
rea analyze-javascript-application /path/to/app --json
rea analyze-web-bundle https://example.com          # website capture + analysis
rea mcp                                             # stdio MCP server (288 tools)
rea <command> --help                                # 200+ analysis commands
```

## Providers not installed (optional, ask-first upstream)

- **Ghidra 12.x + JDK 21+** — native decompilation to pseudocode. Free,
  but a ~500 MB download; REA's doctor says to ask you before installing.
- **JADX headless MCP** — Android APK decompilation (needs JDK).
- **IDA Pro / Hopper** — commercial, bring your own license.
- **Frida** — runtime instrumentation; its npm install script was
  skipped by sandbox policy, so_frida-specific commands may fail.
  Re-enable with `npm i -g --allow-scripts=frida rea-agents@7.2.0`.

JS/Electron, .NET, website and capture analysis need no extra engine.

## Reinstall from scratch

```bash
bash /home/user/rea-mcp/install-rea.sh
```

## Legal/safety note

REA is a connector, not a sandbox: analyzing an untrusted binary runs
parsers with your permissions. Only analyze software you own or are
authorized to examine (interoperability, security research, preservation).
Tool results go to your model provider under its data policy.
