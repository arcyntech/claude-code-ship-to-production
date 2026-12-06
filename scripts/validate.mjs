#!/usr/bin/env node
// Validates every skill, agent and command in this repo plus the plugin manifests.
// Zero dependencies — runs on any Node >= 18.  Usage: node scripts/validate.mjs
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const errors = [];
const warnings = [];
const rel = p => relative(ROOT, p).replaceAll('\\', '/');
const err = (file, msg) => errors.push(`${rel(file)}: ${msg}`);
const warn = (file, msg) => warnings.push(`${rel(file)}: ${msg}`);

/** Parse a simple YAML frontmatter block (flat `key: value` pairs). */
function parseFrontmatter(file) {
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) { err(file, 'missing YAML frontmatter (file must start with ---)'); return null; }
  const data = {};
  for (const [i, line] of m[1].split(/\r?\n/).entries()) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) { err(file, `frontmatter line ${i + 2} is not "key: value": ${line}`); continue; }
    let value = kv[2].trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else if (/^[>|]/.test(value)) { err(file, `frontmatter "${kv[1]}" uses a block scalar; keep it on one line`); }
    else if (/:\s/.test(value)) { err(file, `frontmatter "${kv[1]}" contains ": " — wrap the value in quotes`); }
    if (kv[1] in data) err(file, `duplicate frontmatter key "${kv[1]}"`);
    data[kv[1]] = value;
  }
  return { data, body: m[2] };
}

function checkLinks(file, body) {
  for (const [, target] of body.matchAll(/\]\(([^)\s#]+)(#[^)]*)?\)/g)) {
    if (/^[a-z]+:/i.test(target)) continue;                    // http:, mailto:
    if (!existsSync(join(dirname(file), target))) err(file, `broken relative link: ${target}`);
  }
}

function requireDescription(file, data, { min = 20, max = 1024 } = {}) {
  if (!data.description) return err(file, 'frontmatter "description" is required');
  if (data.description.length < min) err(file, `description is too short (${data.description.length} < ${min} chars)`);
  if (data.description.length > max) err(file, `description is too long (${data.description.length} > ${max} chars)`);
}

const listDir = d => (existsSync(d) ? readdirSync(d) : []);
const counts = { skills: 0, agents: 0, commands: 0 };
const names = { skills: [], agents: [], commands: [] };

// ---- skills/<name>/SKILL.md ----------------------------------------------------
const skillsDir = join(ROOT, 'skills');
for (const dir of listDir(skillsDir)) {
  const full = join(skillsDir, dir);
  if (!statSync(full).isDirectory()) { err(full, 'unexpected file in skills/ (expected a folder)'); continue; }
  const file = join(full, 'SKILL.md');
  if (!existsSync(file)) { err(full, 'missing SKILL.md'); continue; }
  const fm = parseFrontmatter(file);
  if (!fm) continue;
  const { data, body } = fm;
  if (!data.name) err(file, 'frontmatter "name" is required');
  else {
    if (!KEBAB.test(data.name)) err(file, `name "${data.name}" must be kebab-case`);
    if (data.name.length > 64) err(file, 'name must be at most 64 characters');
    if (data.name !== dir) err(file, `name "${data.name}" must match folder name "${dir}"`);
  }
  requireDescription(file, data, { min: 50 });
  if (data.description && !/\buse (when|for|this)\b/i.test(data.description))
    warn(file, 'description should say when to use the skill ("Use when ...")');
  const lines = body.split('\n').length;
  if (lines > 300) warn(file, `body is ${lines} lines; move depth into references/`);
  if (lines < 20) warn(file, `body is only ${lines} lines`);
  checkLinks(file, body);
  for (const ref of listDir(join(full, 'references'))) {
    if (!ref.endsWith('.md')) warn(join(full, 'references', ref), 'reference files should be Markdown');
  }
  counts.skills++; names.skills.push(dir);
}

// ---- agents/<name>.md ------------------------------------------------------------
const agentsDir = join(ROOT, 'agents');
for (const f of listDir(agentsDir).filter(f => f.endsWith('.md'))) {
  const file = join(agentsDir, f);
  const fm = parseFrontmatter(file);
  if (!fm) continue;
  const { data, body } = fm;
  const base = f.replace(/\.md$/, '');
  if (!data.name) err(file, 'frontmatter "name" is required');
  else {
    if (!KEBAB.test(data.name)) err(file, `name "${data.name}" must be kebab-case`);
    if (data.name !== base) err(file, `name "${data.name}" must match file name "${base}"`);
  }
  requireDescription(file, data, { min: 50 });
  if (data.tools !== undefined && !/^[A-Za-z_*]+(\([^)]*\))?(\s*,\s*[A-Za-z_*]+(\([^)]*\))?)*$/.test(data.tools))
    err(file, `tools must be a comma-separated list, got "${data.tools}"`);
  if (data.model && !/^(inherit|sonnet|opus|haiku|fable|claude-[\w.-]+)$/.test(data.model))
    warn(file, `unusual model value "${data.model}"`);
  if (body.trim().length < 200) err(file, 'system prompt body is too short');
  counts.agents++; names.agents.push(base);
}

// ---- commands/<name>.md ----------------------------------------------------------
const commandsDir = join(ROOT, 'commands');
for (const f of listDir(commandsDir).filter(f => f.endsWith('.md'))) {
  const file = join(commandsDir, f);
  const fm = parseFrontmatter(file);
  if (!fm) continue;
  if (!KEBAB.test(f.replace(/\.md$/, ''))) err(file, 'command file name must be kebab-case');
  requireDescription(file, fm.data, { min: 10, max: 300 });
  if (!fm.body.includes('$ARGUMENTS')) warn(file, 'command body does not use $ARGUMENTS');
  counts.commands++; names.commands.push(f.replace(/\.md$/, ''));
}

// ---- plugin manifests --------------------------------------------------------------
function readJson(file) {
  if (!existsSync(file)) { err(file, 'missing'); return null; }
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { err(file, `invalid JSON: ${e.message}`); return null; }
}
const pluginFile = join(ROOT, '.claude-plugin', 'plugin.json');
const marketFile = join(ROOT, '.claude-plugin', 'marketplace.json');
const plugin = readJson(pluginFile);
const market = readJson(marketFile);
if (plugin) {
  if (!plugin.name || !KEBAB.test(plugin.name)) err(pluginFile, '"name" is required and must be kebab-case');
  for (const k of ['version', 'description', 'license']) if (!plugin[k]) err(pluginFile, `"${k}" is required`);
  if (!plugin.author?.name) err(pluginFile, '"author.name" is required');
}
if (market) {
  if (!market.name || !KEBAB.test(market.name)) err(marketFile, '"name" is required and must be kebab-case');
  if (!market.owner?.name) err(marketFile, '"owner.name" is required');
  if (!Array.isArray(market.plugins) || !market.plugins.length) err(marketFile, '"plugins" must be a non-empty array');
  for (const [i, p] of (market.plugins || []).entries()) {
    if (!p.name || !p.source) err(marketFile, `plugins[${i}] needs "name" and "source"`);
    if (typeof p.source === 'string' && p.source.includes('..')) err(marketFile, `plugins[${i}].source must not contain ".."`);
    if (plugin && p.source === './') {
      if (p.name !== plugin.name) err(marketFile, `plugins[${i}].name "${p.name}" must equal plugin.json name "${plugin.name}"`);
      if (p.version && p.version !== plugin.version) err(marketFile, `plugins[${i}].version ${p.version} != plugin.json ${plugin.version}`);
    }
  }
}

// ---- README consistency ---------------------------------------------------------------
const readme = join(ROOT, 'README.md');
if (existsSync(readme)) {
  const text = readFileSync(readme, 'utf8');
  for (const [kind, list] of Object.entries(names))
    for (const n of list) if (!text.includes(n)) err(readme, `${kind.slice(0, -1)} "${n}" is not listed in the README`);
}

// ---- report -------------------------------------------------------------------------------
for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`\nChecked ${counts.skills} skills, ${counts.agents} agents, ${counts.commands} commands, 2 manifests.`);
if (errors.length) { console.log(`✖ ${errors.length} error(s)`); process.exit(1); }
console.log(`✔ All valid${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
