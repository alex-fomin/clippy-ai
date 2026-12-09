# Install Clippy hooks into Claude Code on Windows, including the desktop Code tab.
# The tab reads the plugin in this repo; it does not use ~/.claude/settings.json.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$hooksPath = Join-Path $Root "hooks\hooks.json"
$json = Get-Content -LiteralPath $hooksPath -Raw
$shell = '${CLAUDE_PLUGIN_ROOT}/hooks/run-notify.sh'
$powershell = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"${CLAUDE_PLUGIN_ROOT}/hooks/run-notify.ps1\"'
if ($json.Contains($shell)) {
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllText($hooksPath, $json.Replace($shell, $powershell), $utf8)
}

$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude) {
  throw "claude CLI not found. Install Claude Code, then run this script again."
}

& claude plugin marketplace add $Root
if ($LASTEXITCODE -ne 0) {
  Write-Host "marketplace add exited $LASTEXITCODE; continuing in case it is already registered."
}
& claude plugin install clippy-ai@clippy-local --scope user
if ($LASTEXITCODE -ne 0) { throw "claude plugin install failed with exit $LASTEXITCODE" }

Write-Host ""
Write-Host "Clippy hooks are installed for Claude Code (plugin clippy-ai@clippy-local)."
Write-Host "Open a new Code tab so Claude loads them. Start the overlay with: npm start"
