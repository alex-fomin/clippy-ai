const { spawn, spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");

function installHooks() {
  const script = process.platform === "win32" ? "install-claude-hooks.ps1" : "install-claude-hooks.sh";
  const command = process.platform === "win32"
    ? ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, script)]]
    : ["sh", [path.join(__dirname, script)]];
  const result = spawnSync(command[0], command[1], { cwd: __dirname, stdio: "inherit" });
  if (result.error) console.log("Hook install skipped:", result.error.message);
  else if (result.status) console.log("Hook install exited", result.status, "- starting overlay anyway");
}

installHooks();

const electronPath = require("electron");
const logPath = path.join(__dirname, "clippy.log");

// Build clean env WITHOUT ELECTRON_RUN_AS_NODE
const cleanEnv = {};
for (const [key, val] of Object.entries(process.env)) {
  if (key !== "ELECTRON_RUN_AS_NODE") cleanEnv[key] = val;
}

// Open log file for output
const logFd = fs.openSync(logPath, "a");

const child = spawn(electronPath, ["."], {
  cwd: __dirname,
  detached: true,
  stdio: ["ignore", logFd, logFd],
  env: cleanEnv,
});

child.unref();
fs.closeSync(logFd);
console.log("Clippy AI launched! PID:", child.pid, "Log:", logPath);
