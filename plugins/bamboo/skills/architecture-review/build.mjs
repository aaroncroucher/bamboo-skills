#!/usr/bin/env node
// Checks a review and stamps the viewer into its folder:
//
//   node build.mjs <dir>     # <dir> holds config.json, facts.json and review.json
//
// Writes <dir>/page/: index.html, facts.json and review.json, to publish as one Artifact. The
// page's review.json is yours with the project's view, the main map and the drafted interfaces
// worked in. With interfaces, also writes <dir>/interfaces.md, for the architecture docs folder.
// Exits 1, naming each problem, if review.json refers to anything facts.json lacks.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileInterfaces, GROUPS, interfacesDoc } from './interfaces.mjs';
import { checkMap, defaultMap, fitMap } from './main-map.mjs';
import { loadConfig } from './project-view.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: node build.mjs <dir with config.json, facts.json and review.json>'); process.exit(2); }
const here = path.dirname(fileURLToPath(import.meta.url));
const project = loadConfig(path.join(dir, 'config.json'));
const facts = JSON.parse(readFileSync(path.join(dir, 'facts.json'), 'utf8'));
const review = JSON.parse(readFileSync(path.join(dir, 'review.json'), 'utf8'));

// What the project says once, this review adds to or replaces. The project's view describes the
// code as it was when written, so a part that has gone is dropped and named, not refused.
const { view } = project;
const stale = new Set();
const merge = (kept, own, key) => [...new Map([...(kept ?? []), ...(own ?? [])].map((x) => [key(x), x])).entries()].map(([k, x]) => ({ ...(kept ?? []).find((y) => key(y) === k), ...x }));
review.externals = merge(view.externals, review.externals, (x) => x.id).map((x) => ({ status: 'unchanged', ...x }));
const ids = new Set([...Object.keys(facts.nodes), ...review.externals.map((x) => x.id)]);
const drop = (id) => { if (!ids.has(id)) stale.add(id); return ids.has(id); };
review.runtime = merge((view.runtime ?? []).filter((r) => [drop(r.from), drop(r.to)].every(Boolean)), review.runtime, (r) => `${r.from}>${r.to}`).map((r) => ({ status: 'unchanged', ...r }));
review.about = { ...Object.fromEntries(Object.entries(view.about ?? {}).filter(([id]) => drop(id))), ...review.about };

const problems = [];
const need = (id, where) => { if (!ids.has(id)) problems.push(`${where}: unknown node "${id}"`); };

if (!review.title) problems.push('title: missing');
for (const id of Object.keys(review.notes || {})) need(id, 'notes');
for (const id of Object.keys(review.about || {})) need(id, 'about');
for (const r of review.runtime || []) { need(r.from, 'runtime'); need(r.to, 'runtime'); }
for (const [scope, tiers] of Object.entries(review.tiers || {})) {
  need(scope, 'tiers');
  if (scope === 'system') problems.push('tiers.system: the main map is laid out by `map`, not tiers');
  for (const t of tiers) { if (!t.label) problems.push(`tiers.${scope}: a tier has no label`); for (const id of t.nodes || []) need(id, `tiers.${scope}`); }
}
if (review.map) problems.push(...checkMap(review.map, facts, ids));
else if (view.map) {
  const fitted = fitMap(view.map, facts, ids);
  review.map = fitted.map;
  problems.push(...checkMap(review.map, facts, ids));
  fitted.gone.forEach((id) => stale.add(id));
  if (fitted.joined.length) console.log(`put in its folder's area: ${fitted.joined.join(', ')}`);
} else review.map = defaultMap(facts, review.externals, review.runtime);
if (review.interfaces) {
  if (!facts.proposal) problems.push('interfaces: only a proposal drafts them');
  review.interfaces = { ...compileInterfaces(review.interfaces, project, ids, problems), groups: GROUPS };
}
for (const s of review.sequences || []) {
  if (!s.title) problems.push(`sequences.${s.id}: no title`);
  if (!(s.calls || []).length) problems.push(`sequences.${s.id}: no calls`);
  const walk = (c, depth) => {
    need(c.from, `sequences.${s.id}`); need(c.to, `sequences.${s.id}`);
    if (!c.label) problems.push(`sequences.${s.id}: a call from "${c.from}" has no label`);
    // Every call below the first one returns something, so the stack can unwind on screen.
    if (depth > 0 && !c.returns) problems.push(`sequences.${s.id}: "${c.label}" has no returns`);
    for (const x of c.calls || []) walk(x, depth + 1);
  };
  for (const c of s.calls || []) walk(c, 0);
}
if (facts.proposal) {
  // A proposal says where each feature would live, so no proposed file may be left out.
  if ((review.findings || []).length) problems.push('findings: a proposal has features, not findings');
  const covered = new Set();
  const cover = (id) => { covered.add(id); for (const c of facts.nodes[id]?.children || []) cover(c); };
  for (const f of review.features || []) {
    if (!f.id || !f.title) problems.push(`features.${f.id ?? '?'}: needs an id and a title`);
    if (!(f.nodes || []).length) problems.push(`features.${f.id}: names no nodes`);
    for (const id of f.nodes || []) { need(id, `features.${f.id}`); cover(id); }
  }
  for (const n of Object.values(facts.nodes)) if (n.kind === 'file' && n.status === 'added' && !n.test && !covered.has(n.id)) problems.push(`features: none names the proposed file "${n.id}"`);
} else if ((review.features || []).length) problems.push('features: only a proposal has them');
for (const f of review.findings || []) {
  if (!f.id || !f.title) problems.push(`findings.${f.id ?? '?'}: needs an id and a title`);
  if (!(f.nodes || []).length) problems.push(`findings.${f.id}: names no nodes`);
  if (!['refactor', 'watch', 'direction'].includes(f.kind)) problems.push(`findings.${f.id}: kind must be refactor, watch or direction`);
  for (const id of f.nodes || []) need(id, `findings.${f.id}`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
if (stale.size) console.log(`no longer in the code, so left out; take them out of the project's view file: ${[...stale].join(', ')}`);

const viewer = readFileSync(path.join(here, 'viewer.html'), 'utf8');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = path.join(dir, 'page');
mkdirSync(page, { recursive: true });
writeFileSync(path.join(page, 'index.html'), viewer.replace('{{TITLE}}', () => esc(`${review.title} ${facts.proposal ? 'proposed map' : 'architecture'}`)));
writeFileSync(path.join(page, 'review.json'), JSON.stringify(review));
copyFileSync(path.join(dir, 'facts.json'), path.join(page, 'facts.json'));
console.log(`wrote ${page}`);
if (review.interfaces) { writeFileSync(path.join(dir, 'interfaces.md'), interfacesDoc(review.interfaces, review.title)); console.log(`wrote ${path.join(dir, 'interfaces.md')}`); }
