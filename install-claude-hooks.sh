#!/bin/sh
# Install Clippy hooks into Claude Code, including the desktop Code tab.
# The tab reads the plugin in this repo; it does not use ~/.claude/settings.json.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
cd "$ROOT"
chmod +x "$ROOT/hooks/run-notify.sh"

# A Windows install rewrites hooks.json to PowerShell. Put the shell runner back.
if grep -q 'run-notify.ps1' "$ROOT/hooks/hooks.json"; then
  node -e '
    const fs = require("fs");
    const file = "hooks/hooks.json";
    const powershell = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \\\"${CLAUDE_PLUGIN_ROOT}/hooks/run-notify.ps1\\\"";
    const shell = "${CLAUDE_PLUGIN_ROOT}/hooks/run-notify.sh";
    const text = fs.readFileSync(file, "utf8").split(powershell).join(shell);
    fs.writeFileSync(file, text);
  '
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "claude CLI not found. Install Claude Code, then run this script again." >&2
  exit 1
fi

claude plugin marketplace add "$ROOT" || true
claude plugin install clippy-ai@clippy-local --scope user

echo ""
echo "Clippy hooks are installed for Claude Code (plugin clippy-ai@clippy-local)."
echo "Open a new Code tab so Claude loads them. Start the overlay with: npm start"
