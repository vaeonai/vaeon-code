#!/usr/bin/env node
// Vaeon feed builder: turns CHANGELOG.md and/or git history into a feed.
// Zero dependencies. Node 18+. Works on macOS, Linux, Windows and Termux.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const HELP = `Usage: node scripts/build-feed.mjs [options]

Source
  --source <changelog|git|both>  Where entries come from (default: changelog)
  --changelog <path>             Changelog file (default: CHANGELOG.md)
  --since <YYYY-MM-DD>           Only entries on/after this date
  --limit <n>                    Keep only the newest n entries (default: 50)
  --include-merges               Include merge commits (git source)
  --group                        Group git commits by type: feat, fix, docs, ...

Output
  --format <atom|rss|json>       Feed format (default: atom)
  --out <path>                   Output file (default: feed.xml, feed.rss.xml or feed.json)
  --write-changelog              Also write CHANGELOG.generated.md from git tags (needs --source git or both).
                                 Never overwrites your hand-written CHANGELOG.md.
  --title <text>                 Feed title (default: Vaeon Code Changelog)
  --author <text>                Author name (default: Vaeon)
  --repo <owner/name>            GitHub repo (default: vaeonai/vaeon-code)
  --quiet                        No output except errors
  -h, --help                     Show this help
`;

// ---- args -----------------------------------------------------------------
const argv = process.argv.slice(2);
const opts = {
  source: "changelog", changelog: "CHANGELOG.md", since: null, limit: 50,
  includeMerges: false, group: false, format: "atom", out: null,
  writeChangelog: false, title: "Vaeon Code Changelog", author: "Vaeon",
  repo: "vaeonai/vaeon-code", quiet: false,
};
const needsValue = new Set(["--source","--changelog","--since","--limit","--format","--out","--title","--author","--repo"]);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-h" || a === "--help") { console.log(HELP); process.exit(0); }
  if (needsValue.has(a)) {
    const v = argv[++i];
    if (v === undefined) fail(`Missing value for ${a}`);
    const k = a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());
    opts[k] = k === "limit" ? Number(v) : v;
  } else if (a === "--include-merges") opts.includeMerges = true;
  else if (a === "--group") opts.group = true;
  else if (a === "--write-changelog") opts.writeChangelog = true;
  else if (a === "--quiet") opts.quiet = true;
  else fail(`Unknown option: ${a}\n\n${HELP}`);
}
function fail(msg) { console.error(msg); process.exit(1); }
if (!["changelog","git","both"].includes(opts.source)) fail("--source must be changelog, git or both");
if (!["atom","rss","json"].includes(opts.format)) fail("--format must be atom, rss or json");
if (!Number.isInteger(opts.limit) || opts.limit < 1) fail("--limit must be a positive integer");
if (opts.since && !/^\d{4}-\d{2}-\d{2}$/.test(opts.since)) fail("--since must be YYYY-MM-DD");
if (opts.writeChangelog && opts.source === "changelog") fail("--write-changelog needs --source git or both");
opts.out ??= { atom: "feed.xml", rss: "feed.rss.xml", json: "feed.json" }[opts.format];

const REPO_URL = `https://github.com/${opts.repo}`;
const esc = (s) => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

// ---- source: CHANGELOG.md -------------------------------------------------
function fromChangelog(path) {
  if (!existsSync(path)) { if (opts.source === "changelog") fail(`${path} not found`); return []; }
  const out = []; let cur = null;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const h = line.match(/^##\s+v?(\d+\.\d+\.\d+\S*)\s*-\s*(\d{4}-\d{2}-\d{2})/);
    if (h) { cur = { version: h[1], date: h[2], items: [], origin: "changelog" }; out.push(cur); continue; }
    const b = line.match(/^[-*]\s+(.*)/);
    if (b && cur) cur.items.push({ text: b[1].trim() });
  }
  return out;
}

// ---- source: git history --------------------------------------------------
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const TYPES = { feat:"Features", fix:"Fixes", perf:"Performance", docs:"Docs", refactor:"Refactors", test:"Tests", build:"Build", ci:"CI", chore:"Chores", style:"Style", revert:"Reverts" };

function commitsBetween(range) {
  const args = ["log", "--pretty=format:%H%x1f%aI%x1f%s", ...(opts.includeMerges ? [] : ["--no-merges"])];
  if (range) args.push(range);
  const raw = git(...args);
  return raw ? raw.split("\n").map((l) => { const [hash, date, subject] = l.split("\x1f"); return { hash, date, subject }; }) : [];
}
function toItem(c) {
  const m = c.subject.match(/^(\w+)(?:\([^)]*\))?(!)?:\s*(.*)$/);
  const type = m && TYPES[m[1]] ? m[1] : "other";
  return { text: m && TYPES[m[1]] ? m[3] : c.subject, type, hash: c.hash.slice(0, 7), url: `${REPO_URL}/commit/${c.hash}` };
}
function fromGit() {
  try { git("rev-parse", "--git-dir"); } catch { fail("--source git needs to run inside a git repository"); }
  const tags = git("tag", "--sort=-v:refname").split("\n").filter(Boolean);
  const out = [];
  const head = commitsBetween(tags[0] ? `${tags[0]}..HEAD` : null);
  if (head.length) out.push({ version: "Unreleased", date: head[0].date.slice(0, 10), items: head.map(toItem), origin: "git" });
  tags.forEach((tag, i) => {
    const prev = tags[i + 1];
    const cs = commitsBetween(prev ? `${prev}..${tag}` : tag);
    const date = git("log", "-1", "--format=%aI", tag).slice(0, 10);
    out.push({ version: tag.replace(/^v/, ""), date, items: cs.map(toItem), origin: "git" });
  });
  return out;
}

// ---- gather ---------------------------------------------------------------
let entries = [];
if (opts.source !== "git") entries.push(...fromChangelog(opts.changelog));
if (opts.source !== "changelog") {
  const g = fromGit();
  const have = new Set(entries.map((e) => e.version));
  entries.push(...g.filter((e) => !have.has(e.version)));
}
if (opts.since) entries = entries.filter((e) => e.date >= opts.since);
entries.sort((a, b) => b.date.localeCompare(a.date));
entries = entries.slice(0, opts.limit);
if (!entries.length) fail("No entries found. Add a '## v0.1.0 - YYYY-MM-DD' section or use --source git.");

// ---- render body ----------------------------------------------------------
function bodyHtml(e) {
  const link = (it) => it.url ? ` <a href="${esc(it.url)}">${it.hash}</a>` : "";
  if (opts.group && e.items.some((i) => i.type)) {
    const groups = {};
    for (const it of e.items) (groups[it.type ?? "other"] ??= []).push(it);
    const order = [...Object.keys(TYPES), "other"].filter((k) => groups[k]);
    return order.map((k) => `<h4>${TYPES[k] ?? "Other"}</h4>\n<ul>${groups[k].map((it) => `<li>${esc(it.text)}${link(it)}</li>`).join("")}</ul>`).join("\n");
  }
  return e.items.map((it) => `<p>• ${esc(it.text)}${link(it)}</p>`).join("\n");
}
const tagUrl = (e) => e.version === "Unreleased" ? `${REPO_URL}/commits/main` : `${REPO_URL}/releases/tag/v${e.version}`;
const title = (e) => e.version === "Unreleased" ? "Vaeon Code (unreleased)" : `Vaeon Code v${e.version}`;
const iso = (e) => `${e.date}T00:00:00Z`;
const updated = iso(entries[0]);

// ---- render formats -------------------------------------------------------
function atom() {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<feed xmlns="http://www.w3.org/2005/Atom">`,
    `  <id>${REPO_URL}/blob/main/CHANGELOG.md</id>`,
    `  <title>${esc(opts.title)}</title>`,
    `  <subtitle>Release notes for Vaeon Code</subtitle>`,
    `  <author><name>${esc(opts.author)}</name></author>`,
    `  <link rel="alternate" type="text/html" href="${REPO_URL}/blob/main/CHANGELOG.md"/>`,
    `  <link rel="self" type="application/atom+xml" href="https://raw.githubusercontent.com/${opts.repo}/main/${opts.out}"/>`,
    `  <updated>${updated}</updated>`,
    ...entries.map((e) => [
      `  <entry>`,
      `    <id>${tagUrl(e)}</id>`,
      `    <title>${esc(title(e))}</title>`,
      `    <link rel="alternate" type="text/html" href="${tagUrl(e)}"/>`,
      `    <updated>${iso(e)}</updated>`,
      `    <content type="html">${esc(bodyHtml(e))}</content>`,
      `  </entry>`].join("\n")),
    `</feed>`, ``].join("\n");
}
function rss() {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0"><channel>`,
    `  <title>${esc(opts.title)}</title>`,
    `  <link>${REPO_URL}</link>`,
    `  <description>Release notes for Vaeon Code</description>`,
    `  <lastBuildDate>${new Date(updated).toUTCString()}</lastBuildDate>`,
    ...entries.map((e) => [
      `  <item>`,
      `    <title>${esc(title(e))}</title>`,
      `    <link>${tagUrl(e)}</link>`,
      `    <guid isPermaLink="true">${tagUrl(e)}</guid>`,
      `    <pubDate>${new Date(iso(e)).toUTCString()}</pubDate>`,
      `    <description>${esc(bodyHtml(e))}</description>`,
      `  </item>`].join("\n")),
    `</channel></rss>`, ``].join("\n");
}
function jsonFeed() {
  return JSON.stringify({
    version: "https://jsonfeed.org/version/1.1",
    title: opts.title, home_page_url: REPO_URL,
    feed_url: `https://raw.githubusercontent.com/${opts.repo}/main/${opts.out}`,
    authors: [{ name: opts.author }],
    items: entries.map((e) => ({ id: tagUrl(e), url: tagUrl(e), title: title(e), date_published: iso(e), content_html: bodyHtml(e) })),
  }, null, 2) + "\n";
}
writeFileSync(opts.out, { atom, rss, json: jsonFeed }[opts.format]());

// ---- optional: write CHANGELOG.md from git ---------------------------------
if (opts.writeChangelog) {
  const md = ["# Changelog", "", ...entries.filter((e) => e.origin === "git" && e.version !== "Unreleased").flatMap((e) => [`## v${e.version} - ${e.date}`, "", ...e.items.map((i) => `- ${i.text}`), ""])].join("\n");
  writeFileSync("CHANGELOG.generated.md", md);
}
if (!opts.quiet) console.log(`${opts.out}: ${entries.length} entr${entries.length === 1 ? "y" : "ies"} (${opts.format}, source=${opts.source})`);
