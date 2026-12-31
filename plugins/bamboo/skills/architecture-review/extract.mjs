#!/usr/bin/env node
// Deterministic facts for an architecture review: which files, folders and
// import edges exist before and after a range of commits, and what changed.
// The agent adds meaning on top (review.json); nothing here is opinion.
//
//   node extract.mjs <config.json> > facts.json
//
// The config names the repository (`repoDir`: absolute, or relative to the config
// file), the root folder under review, the base and head commits, and the containers
// (top-level parts of the system) as path prefixes under the root. Git runs at the
// repository's top level, so the script works from any directory.
//
// What a project always says the same way (its root, parts and exclusions) can live in its
// architecture view file instead: see review-format.md.
//
// With `proposal` (the path of a proposal.json, relative to the config file) it maps a
// change nobody has built: "after" is the code at `base` with the proposed files and
// imports added in memory, and `head` is not read. Nothing is written to the repository.

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { loadConfig } from './project-view.mjs';

const configPath = process.argv[2];
if (!configPath) { console.error('usage: node extract.mjs <config.json> > facts.json'); process.exit(2); }
const { config, from, top } = loadConfig(configPath);
if (!config.containers) { console.error('config: no containers, here or in the project\'s view file'); process.exit(2); }
const proposal = config.proposal ? JSON.parse(readFileSync(path.resolve(from, config.proposal), 'utf8')) : null;
const base = config.base;
const head = proposal ? base : config.head;
const root = config.root && config.root !== '.' ? config.root.replace(/\/+$/, '') : '.';
const git = (...args) => execFileSync('git', args, { cwd: top, encoding: 'utf8', maxBuffer: 1 << 28 });

const CODE = /\.(ts|tsx|js|mjs|cjs|jsx|sql|tf|css|html)$/;
const IMPORTABLE = /\.(ts|tsx|js|mjs|cjs|jsx)$/;
const excluded = (f) =>
  (config.exclude ?? []).some((p) => f === p || f.startsWith(p.endsWith('/') ? p : p + '/')) ||
  /(^|\/)(node_modules|fixtures)\//.test(f) ||
  /\.d\.ts$/.test(f);
const isConfig = (f) => /(^|\/)[^/]*\.config\.(c|m)?[jt]s$/.test(f) || /(^|\/)\.dependency-cruiser\.cjs$/.test(f);
const isTest = (f) => /(^|\.|\/)(test|spec)\.[cm]?[jt]sx?$/.test(f) || /(^|\/)(tests?|e2e|__tests__|playwright)\//.test(f);

function listFiles(rev) {
  return git('ls-tree', '-r', '-z', '--name-only', rev, '--', root)
    .split('\0')
    .filter(Boolean)
    .map((f) => path.posix.relative(root, f))
    .filter((f) => (CODE.test(f) || path.posix.basename(f) === 'package.json') && !excluded(f));
}

// Read many blobs in one git process.
function readBlobs(rev, files) {
  const input = files.map((f) => `${rev}:${root === '.' ? '' : root + '/'}${f}`).join('\n') + '\n';
  const out = spawnSync('git', ['cat-file', '--batch'], { cwd: top, input, maxBuffer: 1 << 28 }).stdout;
  const blobs = new Map();
  let i = 0;
  for (const f of files) {
    const nl = out.indexOf(10, i);
    const header = out.subarray(i, nl).toString();
    if (header.endsWith(' missing')) { i = nl + 1; continue; } // git could not find it; read on
    const size = Number(header.split(' ')[2]);
    blobs.set(f, out.subarray(nl + 1, nl + 1 + size).toString('utf8'));
    i = nl + 1 + size + 1;
  }
  return blobs;
}

const SPEC = /(?:^|[\s;])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;(])import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;

// Drops // and /* */ comments but leaves string and template literals whole, so a glob
// such as 'src/*' cannot swallow the imports after it.
function stripComments(src) {
  let out = '';
  for (let i = 0; i < src.length; ) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; out += ' '; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && (c === '`' || src[j] !== '\n')) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}

function resolve(fromFile, spec, fileSet) {
  const dir = path.posix.dirname(fromFile);
  const raw = path.posix.normalize(path.posix.join(dir, spec));
  const noJs = raw.replace(/\.(js|jsx|mjs)$/, '');
  const candidates = [raw, noJs + '.ts', noJs + '.tsx', raw + '.ts', raw + '.tsx', raw + '.js', raw + '.mjs',
    raw + '/index.ts', raw + '/index.tsx', raw + '/index.js'];
  return candidates.find((c) => fileSet.has(c)) ?? null;
}

const BUILTINS = new Set(builtinModules);
function packageOf(spec) {
  if (spec.startsWith('node:') || /^(@\/|~\/|#)/.test(spec)) return null; // built-ins and path aliases
  if (BUILTINS.has(spec) || BUILTINS.has(spec.split('/')[0])) return null;
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function graph(rev) {
  const files = listFiles(rev);
  const fileSet = new Set(files);
  const blobs = readBlobs(rev, files);
  const edges = new Map(); // "from\tto" -> true while every import between them is type-only
  const pkgs = {};
  const about = {};
  for (const [f, src] of blobs) {
    const h = headerComment(src);
    if (h) about[f] = h;
    if (!IMPORTABLE.test(f)) continue;
    for (const m of stripComments(src).matchAll(SPEC)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (spec.startsWith('.')) {
        const to = resolve(f, spec, fileSet);
        const typeOnly = /^\s*[;(]?\s*(import|export)\s+type\s/.test(m[0]);
        const key = `${f}\t${to}`;
        if (to && to !== f) edges.set(key, (edges.get(key) ?? true) && typeOnly);
      } else {
        const p = packageOf(spec);
        if (p) (pkgs[f] ??= new Set()).add(p);
      }
    }
  }
  return {
    files,
    edges: [...edges].map(([e, typeOnly]) => [...e.split('\t'), typeOnly ? 1 : 0]),
    pkgs: Object.fromEntries(Object.entries(pkgs).map(([f, s]) => [f, [...s].sort()])),
    about,
  };
}

// The code at `base` with a proposal applied: the same shape graph() returns. Exits 1,
// naming each problem, if the proposal does not fit the code.
function propose(before, { add = {}, change = {}, remove = [] }) {
  const problems = [];
  const had = new Set(before.files);
  const gone = new Set(remove);
  const has = new Set([...before.files.filter((f) => !gone.has(f)), ...Object.keys(add)]);
  const edges = new Map(before.edges.filter(([a]) => !gone.has(a)).map(([a, b, t]) => [`${a}\t${b}`, t]));
  const pkgs = Object.fromEntries(Object.entries(before.pkgs).filter(([f]) => !gone.has(f)).map(([f, p]) => [f, [...p]]));
  const about = { ...before.about };
  for (const f of Object.keys(add)) {
    if (had.has(f)) problems.push(`add: "${f}" already exists`);
    if (!CODE.test(f) && path.posix.basename(f) !== 'package.json') problems.push(`add: "${f}" is not a kind of file the map shows`);
    if (excluded(f)) problems.push(`add: "${f}" is excluded from the map`);
    if (!add[f].about) problems.push(`add: "${f}" has no about`);
    about[f] = add[f].about;
  }
  for (const f of Object.keys(change)) if (!had.has(f) || gone.has(f)) problems.push(`change: no file "${f}"`);
  for (const f of remove) if (!had.has(f)) problems.push(`remove: no file "${f}"`);
  for (const [f, { imports = [], packages = [], drops = [] }] of [...Object.entries(add), ...Object.entries(change)]) {
    for (const to of drops) if (!edges.delete(`${f}\t${to}`)) problems.push(`"${f}" does not import "${to}", so cannot drop it`);
    for (const spec of imports) {
      const to = spec.replace(/^type:/, '');
      if (!has.has(to)) { problems.push(`"${f}" imports "${to}", which is neither in the code nor proposed`); continue; }
      const key = `${f}\t${to}`;
      edges.set(key, spec === to ? 0 : edges.get(key) ?? 1);
    }
    if (packages.length) pkgs[f] = [...new Set([...(pkgs[f] ?? []), ...packages])].sort();
  }
  // Whatever still imports a removed file would have to change, so the proposal must say so.
  for (const e of edges.keys()) {
    const [from, to] = e.split('\t');
    if (gone.has(to)) problems.push(`remove: "${to}" is still imported by "${from}"; list that under change, with it in drops`);
  }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  return { files: [...has], edges: [...edges].map(([e, t]) => [...e.split('\t'), t]), pkgs, about };
}

// What a file says it does: its leading comment block, as one paragraph.
function headerComment(src) {
  const lines = src.replace(/^#!.*\n/, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  if (lines[i]?.trim().startsWith('/*')) {
    for (; i < lines.length; i++) {
      out.push(lines[i].replace(/^\s*\/\*+\s?|\s*\*+\/\s*$|^\s*\*\s?/g, ''));
      if (lines[i].includes('*/')) break;
    }
  } else {
    for (; i < lines.length && /^\s*(\/\/|--|#)/.test(lines[i]); i++) out.push(lines[i].replace(/^\s*(\/\/|--|#)\s?/, ''));
  }
  const text = out.join('\n').split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, ' ').trim();
  if (text.length < 12 || /eslint|@ts-|prettier|SPDX/i.test(text)) return null;
  return text.length > 700 ? text.slice(0, 697).replace(/\s+\S*$/, '') + '…' : text;
}

// What a folder says it does: the first paragraph of its README, if it has one.
function readmeAbout(rev, dir) {
  const r = spawnSync('git', ['show', `${rev}:${root === '.' ? '' : root + '/'}${dir}/README.md`], { cwd: top, encoding: 'utf8' });
  if (r.status !== 0) return null;
  const para = r.stdout.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !p.startsWith('#'));
  if (!para) return null;
  const text = para.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s*\n\s*/g, ' ');
  return text.length > 700 ? text.slice(0, 697).replace(/\s+\S*$/, '') + '…' : text;
}

// Which PR (first-parent commit on the default branch) touched each file.
function prsByFile() {
  const commits = git('rev-list', '--first-parent', '--reverse', `${base}..${head}`).split('\n').filter(Boolean);
  const prs = [];
  const byFile = {};
  for (const sha of commits) {
    const subject = git('log', '-1', '--format=%s', sha).trim();
    const num = Number((subject.match(/\(#(\d+)\)\s*$/) ?? [])[1] ?? 0) || null;
    const touched = git('diff', '--name-only', '-z', '--no-renames', `${sha}^`, sha, '--', root)
      .split('\0').filter(Boolean).map((f) => path.posix.relative(root, f));
    if (touched.length === 0) continue;
    const id = num ?? sha.slice(0, 7);
    prs.push({ id, sha: sha.slice(0, 7), title: subject.replace(/\s*\(#\d+\)\s*$/, '') });
    for (const f of touched) (byFile[f] ??= []).push(id);
  }
  return { prs, byFile };
}

function numstat() {
  const stat = {};
  for (const line of git('diff', '--numstat', '-z', '--no-renames', base, head, '--', root).split('\0')) {
    if (!line) continue;
    const [a, d, f] = line.split('\t');
    stat[path.posix.relative(root, f)] = { add: a === '-' ? 0 : Number(a), del: d === '-' ? 0 : Number(d) };
  }
  return stat;
}

function lineCount(rev, files) {
  const blobs = readBlobs(rev, files);
  const lines = (s) => (s === '' ? 0 : s.split('\n').length - (s.endsWith('\n') ? 1 : 0));
  return Object.fromEntries([...blobs].map(([f, s]) => [f, lines(s)]));
}

const before = graph(base);
const after = proposal ? propose(before, proposal) : graph(head);
const stat = proposal ? Object.fromEntries(Object.keys(proposal.change ?? {}).map((f) => [f, { add: 0, del: 0 }])) : numstat();
const { prs, byFile } = prsByFile();
const sizeBefore = lineCount(base, before.files);
const sizeAfter = lineCount(head, after.files);

// Containers: the config's top-level parts. A file belongs to the first container whose
// path prefix matches; anything else falls into the catch-all container.
const containers = config.containers.map((c) => ({ ...c, paths: c.paths.map((p) => p.replace(/\/+$/, '')) }));
const catchAll = config.catchAll ?? { id: 'other', label: 'Other' };
function containerOf(f) {
  return containers.find((c) => c.paths.some((p) => f === p || f.startsWith(p + '/'))) ?? catchAll;
}

// Build the tree: system → container → directories (relative to the container's own path) → files.
const nodes = new Map();
const node = (id, props) => {
  if (!nodes.has(id)) nodes.set(id, { id, children: [], ...props });
  return nodes.get(id);
};
node('system', { kind: 'system', label: config.title ?? 'System', parent: null });
for (const c of [...containers, catchAll]) {
  const n = node(c.id, { kind: 'container', label: c.label, parent: 'system', tests: !!c.tests });
  if (!nodes.get('system').children.includes(c.id)) nodes.get('system').children.push(c.id);
  n.collapse = c.collapse ?? null;
}

function placeFile(f) {
  const c = containerOf(f);
  const prefix = c.paths?.find((p) => f === p || f.startsWith(p + '/'));
  const segs = f.split('/');
  const link = (parent, id) => {
    if (!nodes.get(parent).children.includes(id)) nodes.get(parent).children.push(id);
  };
  let parent = c.id;
  let start = 0;
  if (prefix) {
    start = prefix.split('/').length;
    if (c.paths.length > 1) {
      node('dir:' + prefix, { kind: 'dir', label: prefix + '/', parent: c.id, path: prefix });
      link(c.id, 'dir:' + prefix);
      parent = 'dir:' + prefix;
    }
  }
  for (let i = start; i < segs.length - 1; i++) {
    // A configured strip (e.g. "src" under web/) adds no level of its own.
    if ((c.strip ?? []).includes(segs.slice(start, i + 1).join('/'))) continue;
    const dir = segs.slice(0, i + 1).join('/');
    node('dir:' + dir, { kind: 'dir', label: segs[i] + '/', parent, path: dir });
    link(parent, 'dir:' + dir);
    parent = 'dir:' + dir;
  }
  node(f, { kind: 'file', label: segs.at(-1), parent, path: f, test: isTest(f) || !!c.tests, config: isConfig(f) });
  link(parent, f);
}

const beforeSet = new Set(before.files);
const afterSet = new Set(after.files);
for (const f of new Set([...before.files, ...after.files])) placeFile(f);

// File status, then roll status and stats up the tree.
for (const n of nodes.values()) {
  if (n.kind !== 'file') continue;
  const f = n.id;
  n.status = !beforeSet.has(f) ? 'added' : !afterSet.has(f) ? 'removed' : stat[f] ? 'changed' : 'unchanged';
  n.lines = { add: stat[f]?.add ?? 0, del: stat[f]?.del ?? 0, before: sizeBefore[f] ?? 0, after: sizeAfter[f] ?? 0 };
  n.prs = byFile[f] ?? [];
  const pb = new Set(before.pkgs[f] ?? []);
  const pa = new Set(after.pkgs[f] ?? []);
  n.pkgs = { before: [...pb], after: [...pa] };
  const about = n.status === 'removed' ? before.about[f] : after.about[f] ?? before.about[f];
  if (about) n.about = about;
}

function roll(id) {
  const n = nodes.get(id);
  if (n.kind === 'file') return n;
  const kids = n.children.map(roll);
  const files = kids.flatMap((k) => (k.kind === 'file' ? [k] : k._files));
  n._files = files;
  const prodOnly = files.filter((f) => !f.test);
  const prod = prodOnly.length ? prodOnly : files;
  const count = (pred) => prod.filter(pred).length;
  n.stats = {
    filesBefore: count((f) => f.status !== 'added'),
    filesAfter: count((f) => f.status !== 'removed'),
    added: count((f) => f.status === 'added'),
    removed: count((f) => f.status === 'removed'),
    changed: count((f) => f.status === 'changed'),
    testsAdded: files.filter((f) => f.test && f.status === 'added').length,
    testsChanged: files.filter((f) => f.test && f.status === 'changed').length,
    linesBefore: prod.reduce((s, f) => s + f.lines.before, 0),
    linesAfter: prod.reduce((s, f) => s + (f.status === 'removed' ? 0 : f.lines.after), 0),
  };
  const all = files;
  const allExisted = all.some((f) => f.status !== 'added');
  const allExists = all.some((f) => f.status !== 'removed');
  n.status = all.length === 0 ? 'unchanged' : !allExisted ? 'added' : !allExists ? 'removed' : all.some((f) => f.status !== 'unchanged') ? 'changed' : 'unchanged';
  n.prs = [...new Set(all.flatMap((f) => f.prs))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  const pkgSet = (key) => new Set(prodOnly.filter((f) => !f.config).flatMap((f) => f.pkgs[key]));
  const pb = pkgSet('before');
  const pa = pkgSet('after');
  n.pkgs = { added: [...pa].filter((p) => !pb.has(p)).sort(), removed: [...pb].filter((p) => !pa.has(p)).sort(), kept: [...pa].filter((p) => pb.has(p)).sort() };
  return n;
}
roll('system');
nodes.get('system').children = nodes.get('system').children.filter((id) => nodes.get(id)._files.length > 0);

// A directory's public entry (index.ts) changing means its interface changed.
for (const n of nodes.values()) {
  if (n.kind !== 'dir') continue;
  const entry = n.children.map((c) => nodes.get(c)).find((c) => c.kind === 'file' && /^index\.(ts|tsx|js)$/.test(c.label));
  if (entry) n.entry = { id: entry.id, status: entry.status };
  const about = (n.path && (readmeAbout(head, n.path) ?? readmeAbout(base, n.path))) ?? (entry && entry.about);
  if (about) n.about = about;
}

const out = {
  title: config.title,
  repo: config.repo,
  root,
  proposal: !!proposal,
  catchAll: catchAll.id,
  base: { sha: git('rev-parse', '--short', base).trim(), label: config.baseLabel ?? base },
  head: { sha: git('rev-parse', '--short', head).trim(), label: config.headLabel ?? head },
  prs,
  nodes: Object.fromEntries([...nodes.values()].map(({ _files, ...n }) => [n.id, n])),
  edges: { before: before.edges, after: after.edges },
};
process.stdout.write(JSON.stringify(out));
