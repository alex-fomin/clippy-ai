// Claude Clippy - with i18n support
import { initAgent } from "./lib/index.mjs";
import { de, en } from "./i18n.mjs";

const CHARACTERS = [
  { id: "clippy", label: "Clippy" },
  { id: "bonzi", label: "Bonzi" },
  { id: "f1", label: "F1" },
  { id: "genie", label: "Genie" },
  { id: "genius", label: "Genius" },
  { id: "links", label: "Links" },
  { id: "merlin", label: "Merlin" },
  { id: "peedy", label: "Peedy" },
  { id: "rocky", label: "Rocky" },
  { id: "rover", label: "Rover" },
];

let lastSource = "claude";
let muted = localStorage.getItem("clippy-ai-muted") === "1";
let currentCharacter = localStorage.getItem("clippy-ai-character") || "clippy";
if (!CHARACTERS.some((character) => character.id === currentCharacter)) currentCharacter = "clippy";
let switching = false;
let windowDragBound = false;
let dragging = false;
let dragDistance = 0;
let dragStartX = 0;
let dragStartY = 0;
let clickTimer = null;
const wrappedAnimators = new WeakSet();

// A direct import() lets the bundler pull every sprite sheet into one file.
const importAgent = new Function("id", "return import('./lib/agents/' + id + '/index.mjs')");

function loadCharacter(id) {
  return importAgent(id).then((mod) => initAgent(mod.default));
}

// ====== i18n ======
let t = en; // default, overridden by main process
window.clippy.onSetLanguage((lang) => {
  t = lang === "de" ? de : en;
  console.log("Language set:", lang);
});

// ====== State ======
let agent = null;
let currentState = "idle";
let idleTimeout = null;
let lastBubbleTime = 0;
const BUBBLE_THROTTLE_MS = 4500;
const ANIM_HOLD_MS = 2800;
let animName = "";
let animStartedAt = 0;
let pendingAnim = null;
let pendingTimer = null;

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function trunc(s, n) { return !s ? "" : s.length > n ? s.slice(0, n) + "..." : s; }
function fmt(s, v) { return s.replace("%s", v).replace("%d", v); }

// ====== Error Memory ======
const errorMemory = [];
function rememberError(msg) {
  if (!msg) return null;
  const key = msg.slice(0, 80);
  const ex = errorMemory.find(e => e.key === key);
  if (ex) { ex.count++; ex.lastSeen = Date.now(); return ex; }
  const entry = { key, message: msg, count: 1, lastSeen: Date.now() };
  errorMemory.push(entry);
  if (errorMemory.length > 50) errorMemory.shift();
  return null;
}

// ====== Progress Counter ======
let taskToolCount = 0, taskStartTime = 0, taskActive = false;
function startTask() { taskToolCount = 0; taskStartTime = Date.now(); taskActive = true; }
function tickTask() { if (!taskActive) startTask(); taskToolCount++; }
function endTask() {
  const duration = taskActive ? Math.round((Date.now() - taskStartTime) / 1000) : 0;
  const count = taskToolCount;
  taskActive = false; taskToolCount = 0;
  return { count, duration };
}

// ====== Daily Stats ======
const dailyStats = { date: new Date().toDateString(), toolsUsed: 0, filesEdited: new Set(), filesWritten: new Set(), errors: 0, tasksCompleted: 0, bashCommands: 0, searches: 0 };
function trackStat(event) {
  const today = new Date().toDateString();
  if (dailyStats.date !== today) Object.assign(dailyStats, { date: today, toolsUsed: 0, filesEdited: new Set(), filesWritten: new Set(), errors: 0, tasksCompleted: 0, bashCommands: 0, searches: 0 });
  dailyStats.toolsUsed++;
  const tool = event.toolName || "";
  if (tool === "Edit") dailyStats.filesEdited.add(event.message || "?");
  if (tool === "Write") dailyStats.filesWritten.add(event.message || "?");
  if (tool === "Bash") dailyStats.bashCommands++;
  if (["Grep","Glob","WebSearch"].includes(tool)) dailyStats.searches++;
  if (event.type === "error") dailyStats.errors++;
  if (event.type === "task_complete") dailyStats.tasksCompleted++;
}

// ====== Context Memory ======
const recentActions = [];
let conversationContext = { project: "", topic: "", userMessages: [], assistantMessages: [] };

function trackAction(event) {
  const file = (event.message || "").match(/[\w-]+\.\w+/)?.[0] || "";
  recentActions.push({ tool: event.toolName || "", file, message: event.message || "", time: Date.now() });
  if (recentActions.length > 20) recentActions.shift();
  if (event.context) {
    if (event.context.topic) conversationContext.topic = event.context.topic;
    if (event.context.project) conversationContext.project = event.context.project;
    if (event.context.userMessages?.length) conversationContext.userMessages = event.context.userMessages;
    if (event.context.assistantMessages?.length) conversationContext.assistantMessages = event.context.assistantMessages;
  }
}

function getContextPhrase() {
  const phrases = [];
  const ctx = conversationContext;
  const topic = ctx.topic || "";
  const project = ctx.project || "";
  const lastUser = ctx.userMessages?.length ? ctx.userMessages[ctx.userMessages.length - 1] : "";
  const c = t.ctx;

  if (topic) {
    phrases.push(fmt(c.topicStill, trunc(topic, 50)), fmt(c.topicLetter, trunc(topic, 40)),
      fmt(c.topicOverheard, trunc(topic, 40)), fmt(c.topicWord, trunc(topic, 40)));
  }
  if (lastUser) {
    phrases.push(fmt(c.lastWish, trunc(lastUser, 50)), fmt(c.lastExcel, trunc(lastUser, 50)));
  }
  if (project) {
    phrases.push(fmt(c.projectWhen, project), fmt(c.projectStill, project), fmt(c.projectImportant, project));
  }
  if (recentActions.length > 0) {
    const last = recentActions[recentActions.length - 1];
    const files = recentActions.map(a => a.file).filter(Boolean);
    const uniqueFiles = [...new Set(files)];
    const editCount = recentActions.filter(a => a.tool === "Edit" || a.tool === "Write").length;
    const bashCount = recentActions.filter(a => a.tool === "Bash").length;
    const mostEdited = files.sort((a,b) => files.filter(f=>f===b).length - files.filter(f=>f===a).length)[0];
    const timeSince = Date.now() - last.time;

    if (mostEdited && files.filter(f => f === mostEdited).length > 2) {
      phrases.push(fmt(c.fileAgain, mostEdited), fmt(c.filePlease, mostEdited));
    }
    if (editCount > 5) phrases.push(fmt(c.editsMany, editCount));
    if (bashCount > 5) phrases.push(fmt(c.bashMany, bashCount));
    if (uniqueFiles.length > 3) phrases.push(fmt(c.filesMany, uniqueFiles.length));
    if (timeSince > 30000) phrases.push(c.idle);
    if (last.tool === "Edit" && last.file) phrases.push(fmt(c.lastEdit, last.file));
  }
  if (dailyStats.tasksCompleted >= 5) phrases.push(fmt(c.tasksMany, dailyStats.tasksCompleted));
  else if (dailyStats.tasksCompleted === 1) phrases.push(c.tasksOne);

  return phrases.length ? pick(phrases) : pick(t.dblclick);
}

// ====== Quiet advice ======
// One factual note after every session has been quiet, not a joke on a timer.
const ADVICE_AFTER_MS = 3 * 60 * 1000;
const sessions = new Map();
let adviceTimer = null;
let adviceGiven = false;

function sessionOf(event) {
  const id = event.sessionId || "default";
  let session = sessions.get(id);
  if (!session) {
    session = { busy: false, status: "idle", project: "", topic: "", request: "", question: "", files: new Map(), steps: 0, errors: 0, updatedAt: 0 };
    sessions.set(id, session);
  }
  return session;
}

function anyBusy() {
  for (const session of sessions.values()) if (session.busy) return true;
  return false;
}

function fileFrom(event) {
  if (event.toolName !== "Edit" && event.toolName !== "Write") return "";
  return (event.message || "").match(/[\w.-]+\.\w+/)?.[0] || "";
}

function noteSession(event) {
  const session = sessionOf(event);
  session.updatedAt = Date.now();
  if (event.context?.project) session.project = event.context.project;
  if (event.context?.topic) session.topic = event.context.topic;
  const file = fileFrom(event);
  if (file) session.files.set(file, (session.files.get(file) || 0) + 1);

  if (event.type === "user_prompt") {
    session.busy = true;
    session.status = "working";
    session.steps = 0;
    session.errors = 0;
    session.files = new Map();
    session.question = "";
    session.request = cleanRequest(event.userMessage || "");
  } else if (event.type === "thinking" || event.type === "working" || event.type === "working_quiet") {
    session.busy = true;
    session.status = "working";
    session.steps++;
  } else if (event.type === "task_complete") {
    session.busy = false;
    session.status = "done";
  } else if (event.type === "question") {
    session.busy = false;
    session.status = "question";
    session.question = event.message || "";
  } else if (event.type === "error") {
    session.busy = false;
    session.status = "error";
    session.errors++;
  }
  scheduleAdvice();
}

function cleanRequest(text) {
  return (text || "").replace(/\s+/g, " ").trim();
}

function doneMessage(session, count, duration) {
  const lines = [];
  const request = cleanRequest(session.request || session.topic || "");
  if (request) lines.push(trunc(request, 120));

  const file = topFile(session);
  if (file) lines.push(file.count > 1 ? `${file.name} (${file.count})` : file.name);
  let steps = "";
  if (count > 0 && duration > 0) {
    const time = duration > 60 ? `${Math.round(duration / 60)} ${t.min}` : `${duration}s`;
    steps = `${count} ${t.stepsIn} ${time}`;
  } else if (count > 0) {
    steps = `${count} ${count === 1 ? t.step.toLowerCase() : "steps"}`;
  } else if (duration > 0) {
    steps = duration > 60 ? `${Math.round(duration / 60)} ${t.min}` : `${duration}s`;
  }
  if (steps) lines.push(`(${steps})`);
  return trunc(lines.join("\n") || "Done", 200);
}

function topFile(session) {
  let name = "";
  let count = 0;
  for (const [file, n] of session.files) {
    if (n > count) { name = file; count = n; }
  }
  return name ? { name, count } : null;
}

function meaningfulAdvice() {
  const quiet = [...sessions.values()].filter((session) => !session.busy).sort((a, b) => b.updatedAt - a.updatedAt);
  const waiting = quiet.find((session) => session.status === "question" && session.question);
  if (waiting) return trunc(fmt(t.advice.waiting, trunc(waiting.question, 90)), 180);

  const session = quiet[0];
  if (!session) return "";
  const lines = [];
  if (session.project) lines.push(fmt(t.advice.project, session.project));
  const file = topFile(session);
  if (file) lines.push(fmt(t.advice.file, file.count > 1 ? `${file.name} (${file.count})` : file.name));
  if (session.steps > 1) lines.push(fmt(t.advice.steps, session.steps));
  if (session.errors > 0) lines.push(fmt(t.advice.errors, session.errors));
  if (!lines.length && session.topic) lines.push(fmt(t.advice.topic, trunc(session.topic, 90)));
  return trunc(lines.join("\n"), 180);
}

function scheduleAdvice() {
  if (muted || anyBusy()) {
    clearTimeout(adviceTimer);
    adviceTimer = null;
    adviceGiven = false;
    return;
  }
  if (adviceTimer || adviceGiven || sessions.size === 0) return;
  adviceTimer = setTimeout(() => {
    adviceTimer = null;
    if (muted || anyBusy()) return;
    const text = meaningfulAdvice();
    adviceGiven = true;
    if (!text || !agent) return;
    playAnim("GetAttention", true);
    setTimeout(() => showBubble(text), 150);
  }, ADVICE_AFTER_MS);
}

// ====== Pet input ======
function onPetMouseDown(e) {
  if (e.button !== 0) return;
  dragging = true;
  dragDistance = 0;
  dragStartX = e.screenX;
  dragStartY = e.screenY;
  window.clippy.dragStart();
  e.preventDefault();
  e.stopPropagation();
}

function onPetMouseMove(e) {
  if (!dragging) return;
  dragDistance = Math.abs(e.screenX - dragStartX) + Math.abs(e.screenY - dragStartY);
  if (dragDistance > 5) {
    e.preventDefault();
    window.clippy.dragMove();
  }
}

function onPetMouseUp() {
  if (!dragging) return;
  dragging = false;
  window.clippy.dragEnd();
  if (dragDistance < 8) {
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
      onDoubleClick();
      return;
    }
    clickTimer = setTimeout(() => {
      clickTimer = null;
      dismissBubble();
      window.clippy.focusApp(lastSource);
    }, 220);
  }
}

window.addEventListener("clippy-balloon-click", () => {
  dismissBubble();
  window.clippy.focusApp(lastSource);
});

function onPetContextMenu(e) {
  e.preventDefault();
  e.stopPropagation();
  window.clippy.showPetMenu({
    muted,
    character: currentCharacter,
    characters: CHARACTERS,
  });
}

function frameSize(next) {
  const size = next && next._animator && next._animator._data && next._animator._data.framesize;
  return Array.isArray(size) ? size : [124, 93];
}

function placePet(next) {
  const el = next && next._el;
  if (!el) return;
  const [w, h] = frameSize(next);
  const margin = 16;
  el.style.position = "fixed";
  el.style.right = "auto";
  el.style.bottom = "auto";
  el.style.margin = "0";
  el.style.left = Math.max(margin, window.innerWidth - w - margin) + "px";
  el.style.top = Math.max(margin, window.innerHeight - h - margin) + "px";
}

async function fitWindow(next) {
  const [w, h] = frameSize(next);
  await window.clippy.fitWindow({ width: Math.max(w + 80, 460), height: h + 280 });
}

let mouseIgnored = true;

function setMouseIgnored(ignore) {
  if (ignore === mouseIgnored) return;
  mouseIgnored = ignore;
  window.clippy.setIgnoreMouse(ignore);
}

function overPetOrBubble(x, y) {
  const el = document.elementFromPoint(x, y);
  return !!(el && el !== document.body && el !== document.documentElement);
}

window.addEventListener("mousemove", (e) => {
  if (dragging) {
    setMouseIgnored(false);
    return;
  }
  setMouseIgnored(!overPetOrBubble(e.clientX, e.clientY));
}, true);

window.addEventListener("mouseout", (e) => {
  if (!e.relatedTarget && !dragging) setMouseIgnored(true);
});

function bindPet(next) {
  const el = next && next._el;
  if (!el) return;
  el.addEventListener("mousedown", onPetMouseDown, true);
  el.addEventListener("contextmenu", onPetContextMenu, true);
  if (!windowDragBound) {
    window.addEventListener("mousemove", onPetMouseMove, true);
    window.addEventListener("mouseup", onPetMouseUp, true);
    windowDragBound = true;
  }
}

async function presentPet(next) {
  bindPet(next);
  await fitWindow(next);
  next.show(true);
  placePet(next);
}

function silenceSounds() {
  const sounds = agent && agent._animator && agent._animator._sounds;
  if (!sounds) return;
  for (const key of Object.keys(sounds)) {
    try { sounds[key].pause(); } catch { /* already stopped */ }
  }
}

function applyMute() {
  const animator = agent && agent._animator;
  if (animator && !wrappedAnimators.has(animator)) {
    const original = animator._playSound.bind(animator);
    animator._playSound = function playSoundIfAudible() {
      if (!muted) original();
    };
    wrappedAnimators.add(animator);
  }
  if (muted) {
    silenceSounds();
    dismissBubble();
  }
}

function setMuted(next) {
  muted = !!next;
  localStorage.setItem("clippy-ai-muted", muted ? "1" : "0");
  applyMute();
  scheduleAdvice();
}

async function switchCharacter(id) {
  if (!id || id === currentCharacter || switching) return;
  if (!CHARACTERS.some((character) => character.id === id)) return;
  switching = true;
  const previous = agent;
  try {
    const next = await loadCharacter(id);
    agent = next;
    await presentPet(next);
    if (previous && previous !== next) previous.dispose();
    currentCharacter = id;
    animName = "";
    animStartedAt = 0;
    localStorage.setItem("clippy-ai-character", id);
    applyMute();
    next.play("Greeting");
    showBubble(t.greeting);
  } catch (err) {
    console.error("Character switch failed:", err);
    agent = previous;
  } finally {
    switching = false;
  }
}

// ====== Init ======
async function init() {
  try {
    try {
      agent = await loadCharacter(currentCharacter);
    } catch (err) {
      console.error("Character load failed:", err);
      currentCharacter = "clippy";
      agent = await loadCharacter("clippy");
    }
    await presentPet(agent);
    applyMute();
    setTimeout(() => {
      if (!agent) return;
      agent.play("Greeting");
      showBubble(t.greeting);
    }, 800);
    setTimeout(() => setState("idle"), 8000);
  } catch (err) { console.error("Clippy init failed:", err); }
}

// ====== Double-click ======
function onDoubleClick() {
  if (!agent) return;
  const anims = agent.animations ? agent.animations() : [];
  const fun = anims.filter(a => !a.startsWith("Idle") && a !== "Show" && a !== "Hide" && a !== "RestPose");
  if (fun.length > 0) playAnim(pick(fun), true);
  setTimeout(() => showBubble(getContextPhrase()), 150);
}

// ====== Bubble ======
const QUICK_BUBBLE_MS = 2000;
let bubbleSticky = false;
let bubbleHideTimer = null;

function dismissBubble() {
  clearTimeout(bubbleHideTimer);
  bubbleHideTimer = null;
  bubbleSticky = false;
  if (agent && agent.closeBalloon) agent.closeBalloon();
}

function stopBalloonTyping() {
  const balloon = agent && agent._balloon;
  if (!balloon) return;
  window.clearTimeout(balloon._loop);
  balloon._loop = null;
  balloon._active = false;
  balloon._hold = false;
  balloon._addWord = undefined;
  balloon._complete = undefined;
  if (agent._queue) {
    agent._queue.clear();
    agent._queue._active = false;
  }
}

function showBubble(text, sticky) {
  if (muted || !agent || !text) return;
  if (bubbleSticky && !sticky) return;
  clearTimeout(bubbleHideTimer);
  bubbleHideTimer = null;
  bubbleSticky = !!sticky;
  if (sticky && agent._balloon) {
    stopBalloonTyping();
    agent._balloon.speak(() => {}, text, true);
  } else {
    agent.speak(text);
  }
  window.clippy.bubbleShow();
  if (!bubbleSticky) {
    bubbleHideTimer = setTimeout(() => {
      bubbleHideTimer = null;
      bubbleSticky = false;
      if (agent && agent.closeBalloon) agent.closeBalloon();
    }, QUICK_BUBBLE_MS);
  }
}
function canShowBubble() {
  const now = Date.now();
  if (now - lastBubbleTime < BUBBLE_THROTTLE_MS) return false;
  lastBubbleTime = now; return true;
}

// ====== State ======
function setState(state) { currentState = state; window.__clippyNoIdle = (state === "working"); }
function resetIdleTimer() {
  clearTimeout(idleTimeout);
  idleTimeout = setTimeout(() => { if (currentState !== "idle") setState("idle"); }, 60000);
}

// ====== Animation ======
function getAnimation(toolName) {
  const map = { Bash: "CheckingSomething", Write: "Writing", Edit: "Writing", Read: "Searching", Grep: "Searching", Glob: "Searching", Agent: "GetTechy", WebSearch: "Searching" };
  return map[toolName] || "Thinking";
}
function playAnim(name, force) {
  if (!agent || !name) return;
  if (!agent.hasAnimation(name)) name = "Thinking";
  if (!agent.hasAnimation(name)) return;
  if (!force && name === animName) return;
  const elapsed = Date.now() - animStartedAt;
  if (!force && animName && elapsed < ANIM_HOLD_MS) {
    pendingAnim = name;
    if (!pendingTimer) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        const next = pendingAnim;
        pendingAnim = null;
        if (next) playAnim(next, true);
      }, ANIM_HOLD_MS - elapsed);
    }
    return;
  }
  if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
  pendingAnim = null;
  animName = name;
  animStartedAt = Date.now();
  agent._queue.clear();
  if (agent._idleResolve) { agent._idleResolve(); agent._idlePromise = null; agent._idleResolve = null; }
  agent._animator.showAnimation(name, () => {});
}

// ====== Build message ======
function buildMessage(event) {
  const hookMsg = event.message || "";
  const phrases = t.tool[event.toolName];
  const intro = phrases ? pick(phrases) : "";
  // Hook sends filename/detail, we prepend the i18n intro
  if (hookMsg && hookMsg.length > 1) return intro ? `${intro} ${hookMsg}` : hookMsg;
  return intro;
}

// ====== Event handler ======
function handleEvent(event) {
  if (!agent) return;
  if (event.source === "cursor" || event.source === "claude") lastSource = event.source;
  trackStat(event); trackAction(event);
  noteSession(event);

  switch (event.type) {
    case "user_prompt": {
      setState("working"); startTask(); playAnim("Thinking", true);
      break;
    }
    case "thinking": case "working": {
      setState("working");
      tickTask();
      playAnim(getAnimation(event.toolName));
      if (canShowBubble()) {
        const msg = buildMessage(event);
        if (msg) setTimeout(() => showBubble(trunc(msg, 120)), 150);
      }
      break;
    }
    case "working_quiet": {
      setState("working"); tickTask(); playAnim(getAnimation(event.toolName));
      break;
    }
    case "task_complete": {
      setState("done"); const { count, duration } = endTask(); playAnim("Congratulate", true);
      const session = sessionOf(event);
      if (!session.request) session.request = cleanRequest(event.context?.topic || "");
      const msg = doneMessage(session, count, duration);
      showBubble(msg, true);
      setTimeout(() => { if (currentState === "done") setState("idle"); }, 15000);
      break;
    }
    case "question": {
      setState("question"); playAnim("GetAttention", true);
      showBubble(trunc(event.message || pick(t.question), 160), true);
      break;
    }
    case "error": {
      setState("error"); const prev = rememberError(event.message || ""); playAnim("Alert", true);
      if (prev && prev.count > 1) {
        setTimeout(() => showBubble(`${t.errorRepeat} (${prev.count}x)\n${t.hadBefore} ${prev.count - 1}${t.timesBefore}`), 150);
      } else { setTimeout(() => showBubble(pick(t.error)), 150); }
      break;
    }
  }
  resetIdleTimer();
}

window.clippy.onClaudeEvent((event) => {
  console.log("Event:", event.type, event.toolName, event.message?.slice(0, 50));
  handleEvent(event);
});

window.clippy.onMenuAction((action) => {
  if (!action) return;
  if (action.type === "mute") setMuted(!muted);
  if (action.type === "character") switchCharacter(action.id);
});

init(); resetIdleTimer();
