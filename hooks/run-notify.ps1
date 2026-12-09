# Claude on Windows starts hooks with a short PATH, so Node is often invisible.
# Exit 0 when Node is missing so a hook never blocks the session.
$ErrorActionPreference = "SilentlyContinue"

if (-not $env:CLAUDE_PLUGIN_ROOT) { exit 0 }

$node = $null
$cmd = Get-Command node -ErrorAction SilentlyContinue
if ($cmd) { $node = $cmd.Source }

if (-not $node) {
  $candidates = @(
    (Join-Path $env:ProgramFiles "nodejs\node.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "nodejs\node.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe")
  )
  if ($env:NVM_SYMLINK) { $candidates += (Join-Path $env:NVM_SYMLINK "node.exe") }
  if ($env:NVM_HOME) { $candidates += (Join-Path $env:NVM_HOME "node.exe") }
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      $node = $candidate
      break
    }
  }
}

if (-not $node) { exit 0 }

$script = Join-Path $env:CLAUDE_PLUGIN_ROOT "hooks\notify.js"
if (-not (Test-Path -LiteralPath $script)) { exit 0 }

& $node $script @args
exit 0
