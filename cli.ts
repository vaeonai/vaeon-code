#!/usr/bin/env node
// Vaeon Code — minimal agent loop. Zero runtime dependencies (Node 18+, uses global fetch).
// Loop: model call -> tool calls -> results back to the model -> repeat until no tool calls.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { join, resolve } from "node:path";
import { homedir } from "node:os";

const BASE_URL = process.env.VAEON_BASE_URL ?? "https://api.anthropic.com";
const MODEL = process.env.VAEON_MODEL ?? "claude-sonnet-5-5";
const API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
const AUTO_YES = process.env.VAEON_YES === "1"; // skip permission prompts (use with care)
const MAX_TURNS = Number(process.env.VAEON_MAX_TURNS ?? 25);
const cwd = process.cwd();

const c = { dim: (s: string) => `\x1b[2m${s}\x1b[0m`, purple: (s: string) => `\x1b[35m${s}\x1b[0m`,
            green: (s: string) => `\x1b[32m${s}\x1b[0m`, red: (s: string) => `\x1b[31m${s}\x1b[0m` };

// ---- project memory: ~/.vaeon/VAEON.md + ./VAEON.md --------------------------
function loadMemory(): string {
  const files = [join(homedir(), ".vaeon", "VAEON.md"), join(cwd, "VAEON.md")];
  return files.filter(existsSync).map((f) => `# ${f}\n${readFileSync(f, "utf8")}`).join("\n\n");
}
const SYSTEM = `You are Vaeon Code, an agentic coding assistant running in the user's terminal.
Working directory: ${cwd}. Platform: ${process.platform}.
Prefer small, verifiable steps. After editing code, run the project's tests or build if you can.
Read files before editing them. Be concise.\n\n${loadMemory()}`;

// ---- tools ---------------------------------------------------------------
type Input = Record<string, any>;
const TOOLS = [
  { name: "read_file", description: "Read a text file (optionally a line range).",
    input_schema: { type: "object", properties: { path: { type: "string" }, start: { type: "number" }, end: { type: "number" } }, required: ["path"] } },
  { name: "edit_file", description: "Replace old_str with new_str in a file. old_str must occur exactly once. Use old_str='' to create a new file with new_str.",
    input_schema: { type: "object", properties: { path: { type: "string" }, old_str: { type: "string" }, new_str: { type: "string" } }, required: ["path", "old_str", "new_str"] } },
  { name: "grep", description: "Search files for a regex. Skips node_modules and .git.",
    input_schema: { type: "object", properties: { pattern: { type: "string" }, path: { type: "string" } }, required: ["pattern"] } },
  { name: "bash", description: "Run a shell command in the working directory (60s timeout).",
    input_schema: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } },
];

const DENIED_MSG = "DENIED: not approved. In one-shot mode set VAEON_YES=1 to allow edits and shell commands, or run `vaeon` interactively.";
const cap = (s: string, n = 20000) => (s.length > n ? s.slice(0, n) + `\n…[truncated ${s.length - n} chars]` : s);
const safe = (p: string) => resolve(cwd, p);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (st.size < 1_000_000) out.push(p);
  }
  return out;
}

async function confirm(rl: ReturnType<typeof createInterface> | null, what: string): Promise<boolean> {
  if (AUTO_YES) return true;
  if (!rl) return false; // non-interactive and not pre-approved: deny (see DENIED_MSG)
  const a = (await rl.question(`${c.purple("?")} Allow ${what}? [y/N] `)).trim().toLowerCase();
  return a === "y" || a === "yes";
}

async function runTool(name: string, i: Input, rl: ReturnType<typeof createInterface> | null): Promise<string> {
  try {
    if (name === "read_file") {
      const lines = readFileSync(safe(i.path), "utf8").split("\n");
      const s = Math.max(1, i.start ?? 1), e = Math.min(lines.length, i.end ?? lines.length);
      return cap(lines.slice(s - 1, e).map((l, k) => `${s + k}\t${l}`).join("\n"));
    }
    if (name === "grep") {
      const re = new RegExp(i.pattern);
      const root = safe(i.path ?? ".");
      const files = statSync(root).isDirectory() ? walk(root) : [root];
      const hits: string[] = [];
      for (const f of files) {
        let text: string; try { text = readFileSync(f, "utf8"); } catch { continue; }
        text.split("\n").forEach((l, k) => { if (re.test(l) && hits.length < 200) hits.push(`${f.replace(cwd + "/", "")}:${k + 1}: ${l.trim()}`); });
      }
      return hits.join("\n") || "No matches.";
    }
    if (name === "edit_file") {
      const p = safe(i.path);
      if (!(await confirm(rl, `edit ${i.path}`))) return DENIED_MSG;
      if (i.old_str === "") {
        if (existsSync(p)) return "Error: file exists; provide old_str to edit it.";
        writeFileSync(p, i.new_str); return `Created ${i.path}`;
      }
      const text = readFileSync(p, "utf8");
      const n = text.split(i.old_str).length - 1;
      if (n !== 1) return `Error: old_str occurs ${n} times (must be exactly 1).`;
      writeFileSync(p, text.replace(i.old_str, () => i.new_str)); return `Edited ${i.path}`;
    }
    if (name === "bash") {
      if (!(await confirm(rl, `run: ${i.command}`))) return DENIED_MSG;
      try { return cap(execSync(i.command, { cwd, encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "pipe"] }) || "(no output)"); }
      catch (e: any) { return cap(`Exit ${e.status ?? "?"}\n${e.stdout ?? ""}${e.stderr ?? ""}`); }
    }
    return `Unknown tool: ${name}`;
  } catch (e: any) { return `Error: ${e.message}`; }
}

// ---- agent loop ----------------------------------------------------------
async function callModel(messages: any[]): Promise<any> {
  const res = await fetch(`${BASE_URL}/v1/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4096, system: SYSTEM, tools: TOOLS, messages }),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 500)}`);
  return res.json();
}

async function agent(messages: any[], rl: ReturnType<typeof createInterface> | null) {
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const reply = await callModel(messages);
    messages.push({ role: "assistant", content: reply.content });
    const uses = reply.content.filter((b: any) => b.type === "tool_use");
    for (const b of reply.content) if (b.type === "text" && b.text.trim()) console.log(b.text);
    if (!uses.length) return;
    const results = [];
    for (const u of uses) {
      console.log(c.purple("●"), u.name, c.dim(JSON.stringify(u.input).slice(0, 100)));
      const out = await runTool(u.name, u.input, rl);
      console.log(c.dim("  " + out.split("\n")[0].slice(0, 100)));
      results.push({ type: "tool_result", tool_use_id: u.id, content: out });
    }
    messages.push({ role: "user", content: results });
  }
  console.log(c.red(`Stopped after ${MAX_TURNS} turns.`));
}

// ---- entry ---------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "-h" || args[0] === "--help") {
    console.log("Usage: vaeon [prompt]\n  vaeon                 interactive session\n  vaeon \"fix the tests\" one-shot (bash/edit denied unless VAEON_YES=1)\n\nEnv: ANTHROPIC_API_KEY, VAEON_MODEL, VAEON_BASE_URL, VAEON_YES=1, VAEON_MAX_TURNS");
    return;
  }
  if (!API_KEY) { console.error("Set ANTHROPIC_API_KEY first."); process.exit(1); }
  const messages: any[] = [];
  if (args.length) {
    messages.push({ role: "user", content: args.join(" ") });
    await agent(messages, null);
    return;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(c.purple("Vaeon Code") + c.dim(`  ${MODEL}  (Ctrl+C to exit)`));
  for (;;) {
    const line = (await rl.question(c.purple("❯ "))).trim();
    if (!line) continue;
    messages.push({ role: "user", content: line });
    try { await agent(messages, rl); } catch (e: any) { console.error(c.red(e.message)); }
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
