const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require("electron");
const path = require("path");
const http = require("http");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const { WebSocketServer } = require("ws");

// Windows needs this for a transparent overlay. On macOS it blurs the sprite.
if (process.platform === "win32") {
  app.disableHardwareAcceleration();
}

let systemLang = "en";

function detectLanguage() {
  try {
    const locale = app.getLocale().toLowerCase();
    systemLang = locale.startsWith("de") ? "de" : "en";
    console.log("System language:", systemLang, "locale:", locale);
  } catch (e) {
    console.log("Language detection failed, defaulting to en:", e.message);
  }
}

function pinWindow() {
  if (!win || win.isDestroyed()) return;
  if (process.platform === "darwin") {
    win.setAlwaysOnTop(true, "floating");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setFullScreenable(false);
  } else {
    win.setAlwaysOnTop(true);
  }
}

let win = null;
let tray = null;
let quitting = false;
let userHid = false;

function revealWindow() {
  if (quitting || userHid || !win || win.isDestroyed()) return;
  if (!win.isVisible()) win.showInactive();
  pinWindow();
}
const sessions = new Map();
const PORT = 19542;

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const workArea = display.workArea;
  const scale = display.scaleFactor || 1;
  const winW = 320;
  const winH = 420;
  console.log("workArea:", JSON.stringify(workArea), "scale:", scale);

  const windowOptions = {
    width: winW,
    height: winH,
    x: workArea.x + workArea.width - winW - 20,
    y: workArea.y + workArea.height - winH - 20,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: process.platform !== "darwin",
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  };
  if (process.platform !== "darwin") windowOptions.type = "toolbar";
  win = new BrowserWindow(windowOptions);

  pinWindow();
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, "renderer", "index.html"));

  win.webContents.on("did-finish-load", () => {
    win.webContents.send("set-language", systemLang);
  });

  win.on("close", (e) => {
    if (!quitting) { e.preventDefault(); userHid = true; win.hide(); }
  });

  win.on("blur", () => revealWindow());

  win.webContents.on("console-message", (_e, _lvl, msg) => {
    console.log("[R]", msg);
  });
}

function createTray() {
  try {
    const size = 16;
    const buf = Buffer.alloc(size * size * 4);
    // Paperclip icon
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const outer = (x >= 4 && x <= 12 && y >= 1 && y <= 14) &&
          ((x <= 5 || x >= 11) || y <= 2 || y >= 13);
        const inner = (x >= 7 && x <= 9 && y >= 4 && y <= 11) &&
          ((x === 7 || x === 9) || y <= 5 || y >= 10);
        if (outer && !inner) {
          buf[i] = 180; buf[i+1] = 190; buf[i+2] = 210; buf[i+3] = 255;
        }
      }
    }
    const icon = nativeImage.createFromBuffer(buf, { width: size, height: size });
    if (process.platform === "darwin") icon.setTemplateImage(true);
    tray = new Tray(icon);
    tray.setToolTip("Clippy AI");
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "Show", click: () => { userHid = false; win && win.showInactive(); } },
      { label: "Hide", click: () => { userHid = true; win && win.hide(); } },
      { type: "separator" },
      { label: "Quit", click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on("click", () => {
      if (!win) return;
      if (win.isVisible()) { userHid = true; win.hide(); }
      else { userHid = false; win.showInactive(); }
    });
    return true;
  } catch (e) { console.log("Tray error:", e.message); return false; }
}

function startServer() {
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/event") {
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 102400) { req.destroy(); return; } });
      req.on("end", () => {
        try { onEvent(JSON.parse(body)); res.writeHead(200); res.end("ok"); }
        catch { res.writeHead(400); res.end(); }
      });
    } else if (req.url === "/health") {
      res.writeHead(200); res.end("alive");
    } else { res.writeHead(404); res.end(); }
  });

  const wss = new WebSocketServer({ server });
  wss.on("connection", (ws) => {
    ws.on("message", (d) => { try { onEvent(JSON.parse(d.toString())); } catch {} });
  });

  server.listen(PORT, "127.0.0.1", () => console.log("Clippy AI on port", PORT));
  server.on("error", (e) => {
    console.log("Server error:", e.code);
    if (e.code === "EADDRINUSE") {
      console.log("Port already in use - another Clippy AI may be running. Quitting.");
      quitting = true;
      app.quit();
    }
  });
  return { server, wss };
}

function onEvent(event) {
  const id = event.sessionId || "?";
  sessions.set(id, {
    id, title: event.title || "Claude", status: event.type,
    lastMessage: event.message || "", cwd: event.cwd || "", timestamp: Date.now(),
  });
  if (win && !win.isDestroyed()) {
    win.webContents.send("claude-event", { ...event, sessions: [...sessions.values()] });
    if (["task_complete", "question", "error"].includes(event.type)) {
      resizeForBubble(true);
      if (!userHid) {
        if (!win.isVisible()) win.showInactive();
        win.moveTop();
      }
    }
  }
}

function resizeForBubble(show) {
  // Window is now always big enough for bubble, no resize needed
}

setInterval(() => {
  const cutoff = Date.now() - 5 * 60_000;
  for (const [id, s] of sessions) { if (s.timestamp < cutoff) sessions.delete(id); }
}, 60_000);

// ========= Lifecycle =========
// Suppress error dialogs (EADDRINUSE etc) - just quit silently
process.on("uncaughtException", (err) => {
  console.log("Uncaught:", err.message);
  app.exit(0);
});

let serverRefs;

app.on("ready", () => {
  console.log("App ready");
  detectLanguage();
  if (process.platform === "darwin") app.dock.hide();
  createWindow();
  const trayOk = createTray();
  if (process.platform === "darwin" && !trayOk) app.dock.show();
  serverRefs = startServer();
  setupAutostart();

  ipcMain.on("hide-window", () => { userHid = true; win && win.hide(); });
  ipcMain.on("set-ignore-mouse", (_e, ignore) => {
    if (!win || win.isDestroyed()) return;
    if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
    else win.setIgnoreMouseEvents(false);
  });

  ipcMain.handle("fit-window", (_e, size) => {
    if (!win || win.isDestroyed()) return false;
    const width = Math.max(280, Math.min(640, Number(size && size.width) || 460));
    const height = Math.max(320, Math.min(760, Number(size && size.height) || 480));
    const area = screen.getPrimaryDisplay().workArea;
    win.setBounds({
      width,
      height,
      x: Math.round(area.x + area.width - width - 20),
      y: Math.round(area.y + area.height - height - 20),
    });
    revealWindow();
    return true;
  });

  ipcMain.on("pet-context-menu", (_e, state) => {
    if (!win || win.isDestroyed()) return;
    userHid = false;
    revealWindow();
    const characters = Array.isArray(state && state.characters) ? state.characters : [];
    const menu = Menu.buildFromTemplate([
      {
        label: "Mute",
        type: "checkbox",
        checked: !!(state && state.muted),
        click: () => {
          revealWindow();
          if (win && !win.isDestroyed()) win.webContents.send("pet-menu-action", { type: "mute" });
        },
      },
      {
        label: "Выбрать персонажа",
        submenu: characters.map((character) => ({
          label: String(character.label || character.id),
          type: "radio",
          checked: character.id === (state && state.character),
          click: () => {
            revealWindow();
            if (win && !win.isDestroyed()) {
              win.webContents.send("pet-menu-action", { type: "character", id: character.id });
            }
          },
        })),
      },
      { type: "separator" },
      {
        label: "Выход",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]);
    if (process.platform === "darwin") win.setFocusable(true);
    menu.once("menu-will-close", () => {
      if (process.platform === "darwin" && win && !win.isDestroyed()) win.setFocusable(false);
    });
    menu.popup({ window: win });
  });

  // Resize window when bubble shows/hides
  ipcMain.on("bubble-show", () => resizeForBubble(true));
  ipcMain.on("bubble-hide", () => resizeForBubble(false));

  // Click-to-Focus: bring VSCode to front (10)
  ipcMain.on("focus-app", (_e, source) => {
    try {
      if (win) win.setAlwaysOnTop(false);
      const script = path.join(__dirname, "hooks", "focus-vscode.ps1");
      const appName = source === "cursor" ? "Cursor" : "Claude";
      const cmd = process.platform === "darwin"
        ? ["open", ["-a", appName]]
        : ["powershell.exe", ["-NoProfile", "-File", script]];
      execFile(cmd[0], cmd[1], { timeout: 3000 }, (err) => {
        if (err) console.log("focus-app err:", err.message);
        setTimeout(() => pinWindow(), 500);
      });
    } catch (e) { console.log("focus-app err:", e.message); }
  });

  // Dragging
  ipcMain.on("drag-start", (_e) => {
    try {
      if (win && !win.isDestroyed()) {
        // Use Electron's built-in window moving
        const { x, y } = screen.getCursorScreenPoint();
        const [wx, wy] = win.getPosition();
        win._dragOffset = { x: x - wx, y: y - wy };
      }
    } catch (e) { console.log("drag-start err:", e.message); }
  });

  ipcMain.on("drag-move", (_e) => {
    try {
      if (win && !win.isDestroyed() && win._dragOffset) {
        const { x, y } = screen.getCursorScreenPoint();
        win.setPosition(x - win._dragOffset.x, y - win._dragOffset.y);
      }
    } catch (e) { console.log("drag-move err:", e.message); }
  });

  ipcMain.on("drag-end", () => {
    if (win) win._dragOffset = null;
  });
});

// ====== Autostart (9) ======
function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setupMacLoginItem() {
  const agentDir = path.join(os.homedir(), "Library", "LaunchAgents");
  fs.mkdirSync(agentDir, { recursive: true });
  const label = "com.clippy-ai";
  const plistPath = path.join(agentDir, `${label}.plist`);
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(process.execPath)}</string>
    <string>${xmlEscape(__dirname)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>LimitLoadToSessionType</key>
  <string>Aqua</string>
</dict>
</plist>
`;
  fs.writeFileSync(plistPath, plist, "utf8");
  console.log("Autostart installed:", plistPath);
}

function setupAutostart() {
  if (process.platform === "darwin") {
    try {
      setupMacLoginItem();
    } catch (e) { console.log("Autostart setup error:", e.message); }
    return;
  }
  if (process.platform !== "win32") return;
  try {
    const { execSync } = require("child_process");
    const launchScript = path.join(__dirname, "launch.js").replace(/\\/g, "\\\\");
    const nodePath = "C:\\\\Program Files\\\\nodejs\\\\node.exe";
    const regCmd = `reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "ClippyAI" /t REG_SZ /d "\\"${nodePath}\\" \\"${launchScript}\\"" /f`;
    execSync(regCmd, { timeout: 5000 });
    console.log("Autostart installed via registry");
  } catch (e) { console.log("Autostart setup error:", e.message); }
}

app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  quitting = true;
  if (serverRefs) { serverRefs.server.close(); serverRefs.wss.close(); }
});
