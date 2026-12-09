const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("clippy", {
  onClaudeEvent: (cb) => ipcRenderer.on("claude-event", (_e, d) => cb(d)),
  dragStart: () => ipcRenderer.send("drag-start"),
  dragMove: () => ipcRenderer.send("drag-move"),
  dragEnd: () => ipcRenderer.send("drag-end"),
  bubbleShow: () => ipcRenderer.send("bubble-show"),
  bubbleHide: () => ipcRenderer.send("bubble-hide"),
  focusApp: (source) => ipcRenderer.send("focus-app", source),
  onSetLanguage: (cb) => ipcRenderer.on("set-language", (_e, lang) => cb(lang)),
  showPetMenu: (state) => ipcRenderer.send("pet-context-menu", state),
  onMenuAction: (cb) => ipcRenderer.on("pet-menu-action", (_e, action) => cb(action)),
  fitWindow: (size) => ipcRenderer.invoke("fit-window", size),
  setIgnoreMouse: (ignore) => ipcRenderer.send("set-ignore-mouse", !!ignore),
});
