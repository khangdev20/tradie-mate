#!/usr/bin/env node
// MCP server (stdio, no dependencies) with one tool: edit_design.
// Claude sends a short instruction; this server asks Qwen to rewrite a .dc.html
// file in design/, writes the result to disk, and returns only a short summary.
// The HTML never goes back through Claude, which keeps token use low.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DESIGN_DIR = path.resolve(process.env.DESIGN_DIR || path.join(HERE, '..', '..', 'design'));
const BASE_URL = (process.env.QWEN_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
const MODEL = process.env.QWEN_MODEL || 'qwen-max';
const API_KEY = process.env.QWEN_API_KEY || '';

const RULES_FILE = path.join(DESIGN_DIR, 'design-rules.json');

function loadRules() {
  if (!fs.existsSync(RULES_FILE)) throw new Error('design-rules.json not found in ' + DESIGN_DIR);
  return JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
}

function buildSystem(rules) {
  return `You edit one HTML file of a mobile/web design canvas called TradieMate. Every edit must stay consistent with the design system below.

Output rules:
- Return the COMPLETE updated file and nothing else. No markdown fences, no commentary.
- Keep the file structure: <x-dc> wrapper, <helmet> block, the artboard div with its fixed width and height, and the <script type="text/x-dc" data-dc-script> block with class Component extends DCLogic and renderVals(). Keep <script src="./support.js"> in head.
- Change only what the instruction asks. Keep everything else exactly as is.

Design system (JSON, authoritative):
${JSON.stringify({ colors: rules.colors.core, typography: rules.typography, radius: rules.radius, components: rules.components, rules: rules.rules })}

Use only the listed colors, font sizes, font weights and border radii. Reuse the patterns of the existing file.`;
}

function resolveFile(name) {
  const clean = String(name || '').replace(/^\/+/, '');
  if (!clean.endsWith('.dc.html')) throw new Error('file must end with .dc.html');
  const full = path.resolve(DESIGN_DIR, clean);
  if (!full.startsWith(DESIGN_DIR + path.sep)) throw new Error('file must be inside design/');
  if (!fs.existsSync(full)) throw new Error('file not found: ' + clean);
  return full;
}

function stripFences(text) {
  let t = String(text).trim();
  const m = t.match(/^```(?:html)?\s*\n([\s\S]*?)\n```$/);
  if (m) t = m[1];
  return t.trim() + '\n';
}

function validate(html) {
  const problems = [];
  if (!html.includes('<x-dc>') || !html.includes('</x-dc>')) problems.push('missing <x-dc> wrapper');
  if (!html.includes('data-dc-script')) problems.push('missing data-dc-script block');
  if (!html.includes('extends DCLogic')) problems.push('missing DCLogic component class');
  if (!html.includes('support.js')) problems.push('missing support.js script tag');
  const opens = (html.match(/<div\b/g) || []).length;
  const closes = (html.match(/<\/div>/g) || []).length;
  if (opens !== closes) problems.push('div tags unbalanced (' + opens + ' open, ' + closes + ' close)');
  return problems;
}

function lint(original, html, rules) {
  const problems = [];
  const allowed = new Set([...Object.values(rules.colors.core), ...(rules.colors.legacy || [])].map((c) => c.toUpperCase()));
  const bad = new Set();
  for (const h of html.match(/#[0-9A-Fa-f]{6}\b/g) || []) if (!allowed.has(h.toUpperCase())) bad.add(h.toUpperCase());
  if (bad.size) problems.push('colors outside the design system: ' + [...bad].join(', '));
  const weights = new Set(rules.typography.weights);
  const badW = new Set();
  for (const m of html.matchAll(/font-weight:\s*(\w+)/g)) { const w = /^\d+$/.test(m[1]) ? Number(m[1]) : m[1]; if (!weights.has(w)) badW.add(m[1]); }
  if (badW.size) problems.push('font weights not allowed: ' + [...badW].join(', '));
  const sizes = new Set(rules.typography.sizes);
  const badS = new Set();
  for (const m of html.matchAll(/font-size:\s*(\d+)px/g)) if (!sizes.has(Number(m[1]))) badS.add(m[1] + 'px');
  if (badS.size) problems.push('font sizes not in scale: ' + [...badS].join(', '));
  const radii = new Set(rules.radius.allowed);
  const badR = new Set();
  for (const m of html.matchAll(/border-radius:\s*(\d+)px/g)) if (!radii.has(Number(m[1]))) badR.add(m[1] + 'px');
  if (badR.size) problems.push('border radii not in scale: ' + [...badR].join(', '));
  const count = (t, re) => (t.match(re) || []).length;
  if (count(html, /gradient\(/g) > count(original, /gradient\(/g)) problems.push('new gradient added');
  if (count(html, /box-shadow:/g) > count(original, /box-shadow:/g)) problems.push('new box-shadow added');
  return problems;
}

async function callQwen(original, instruction, system) {
  if (!API_KEY) throw new Error('QWEN_API_KEY is not set in the environment of this MCP server');
  const res = await fetch(BASE_URL + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + API_KEY },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: 'Instruction: ' + instruction + '\n\nCurrent file:\n' + original }
      ]
    })
  });
  const body = await res.text();
  if (!res.ok) throw new Error('Qwen API error ' + res.status + ': ' + body.slice(0, 300));
  const data = JSON.parse(body);
  const out = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!out) throw new Error('Qwen returned no content');
  return out;
}

async function editDesign(args) {
  const full = resolveFile(args.file);
  const instruction = String(args.instruction || '').trim();
  if (!instruction) throw new Error('instruction is required');
  const original = fs.readFileSync(full, 'utf8');
  const rules = loadRules();
  const updated = stripFences(await callQwen(original, instruction, buildSystem(rules)));
  const problems = validate(updated).concat(lint(original, updated, rules));
  if (problems.length) {
    const rejected = full + '.rejected.html';
    fs.writeFileSync(rejected, updated);
    return 'NOT applied. Problems: ' + problems.join('; ') + '. Qwen output saved to ' + path.basename(rejected) + '. Original file untouched.';
  }
  const backupDir = path.join(DESIGN_DIR, '.backup');
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(path.join(backupDir, path.basename(full) + '.' + Date.now() + '.bak'), original);
  fs.writeFileSync(full, updated);
  const before = original.split('\n').length;
  const after = updated.split('\n').length;
  return 'Applied to ' + path.relative(DESIGN_DIR, full) + ' with ' + MODEL + '. Lines ' + before + ' -> ' + after + '. Backup in design/.backup. File path: ' + full;
}

const TOOLS = [{
  name: 'edit_design',
  description: 'Ask Qwen to edit one design file (design/*.dc.html). The file is rewritten on disk and only a short summary is returned. Publish it afterwards with publish_files using the returned path.',
  inputSchema: {
    type: 'object',
    properties: {
      file: { type: 'string', description: 'File name inside design/, for example Settings.dc.html' },
      instruction: { type: 'string', description: 'What to change, in one or two sentences' }
    },
    required: ['file', 'instruction']
  }
}];

function send(msg) { process.stdout.write(JSON.stringify(msg) + '\n'); }

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'design-qwen', version: '0.1.0' } } });
  }
  if (method === 'notifications/initialized' || (method && method.startsWith('notifications/'))) return;
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  if (method === 'tools/call') {
    try {
      if (params.name !== 'edit_design') throw new Error('unknown tool ' + params.name);
      const text = await editDesign(params.arguments || {});
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
    } catch (e) {
      return send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] } });
    }
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try { handle(JSON.parse(line)); } catch (e) { /* ignore malformed line */ }
  }
});
