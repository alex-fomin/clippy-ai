#!/usr/bin/env node
// Translate a Grok Build hook payload into the JSON notify.js already understands.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const NOTIFY = path.join(__dirname, "notify.js");

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  let hook = {};
  try { hook = JSON.parse(input); } catch {}
  const mapped = mapEvent(process.argv[2] || "", hook);
  if (!mapped) return finish();
  const child = spawn(process.execPath, [NOTIFY, mapped.event, mapped.message || ""], {
    stdio: ["pipe", "ignore", "ignore"],
  });
  child.on("error", finish);
  child.on("close", finish);
  child.stdin.end(JSON.stringify(mapped.hook));
});

function finish() {
  process.stdout.write("{}\n");
  process.exit(0);
}

function mapEvent(eventName, hook) {
  const base = {
    session_id: hook.conversation_id || hook.generation_id || "grok",
    cwd: hook.cwd || (Array.isArray(hook.workspace_roots) ? hook.workspace_roots[0] : "") || "",
    transcript_path: hook.transcript_path || "",
  };
  const toolName = hook.tool_name || "";
  const toolInput = normalizeToolInput(toolName, hook.tool_input || {});
  const filePath = resolveFile(base.cwd, toolInput.file_path);
  if (filePath) toolInput.file_path = filePath;

  switch (eventName) {
    case "beforeSubmitPrompt":
      return { event: "user_prompt", hook: { ...base, prompt: hook.prompt || "" } };
    case "preToolUse":
      return { event: "thinking", hook: { ...base, tool_name: claudeTool(toolName, filePath, true), tool_input: toolInput } };
    case "postToolUse":
      if (isQuestion(toolName)) {
        return { event: "question", hook: { ...base, tool_name: "AskUserQuestion", tool_input: toolInput } };
      }
      if (isMutating(toolName)) {
        return {
          event: "post_tool",
          hook: { ...base, tool_name: claudeTool(toolName, filePath, false), tool_input: toolInput, tool_response: hook.tool_output || {} },
        };
      }
      return null;
    case "postToolUseFailure":
      return { event: "error", message: "tool failed", hook: base };
    case "stop":
      if (hook.status === "aborted") return null;
      if (hook.status === "error") return { event: "error", message: "session error", hook: base };
      return { event: "task_complete", hook: base };
    default:
      return null;
  }
}

function isQuestion(name) {
  return name === "AskQuestion" || name === "AskUserQuestion";
}

function isMutating(name) {
  return name === "Shell" || name === "Bash" || name === "Write" || name === "StrReplace" || name === "Edit";
}

function resolveFile(cwd, filePath) {
  if (!filePath) return "";
  return path.isAbsolute(filePath) ? filePath : (cwd ? path.resolve(cwd, filePath) : filePath);
}

function claudeTool(name, filePath, beforeWrite) {
  switch (name) {
    case "Shell": return "Bash";
    case "StrReplace": return "Edit";
    case "Write":
      if (beforeWrite && filePath && fs.existsSync(filePath)) return "Edit";
      return "Write";
    case "Task": return "Agent";
    case "WebFetch": return "WebSearch";
    case "AskQuestion": return "AskUserQuestion";
    default: return name;
  }
}

function normalizeToolInput(name, input) {
  const filePath = input.file_path || input.path || "";
  const command = input.command || "";
  const question = input.question
    || (Array.isArray(input.questions) && (input.questions[0]?.prompt || input.questions[0]?.question))
    || "";
  return { ...input, file_path: filePath, command, question };
}

setTimeout(() => { if (!input) process.stdin.emit("end"); }, 300);
