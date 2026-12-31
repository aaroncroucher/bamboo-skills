// extract.mjs and build.mjs, run for real against a small repository: mapping a proposal, laying
// out the main map with and without a project's view file, and drafting interfaces.
//
//   node --test plugins/bamboo/skills/architecture-review/tests/proposal.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { declaration, diffLines, exportsOf } from '../interfaces.mjs';

const skill = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'proposal-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const FILES = {
  'src/api/app.ts': "import './legacy';\nimport '../storage/index';\n",
  'src/api/legacy.ts': '// The old way in.\n',
  'src/storage/index.ts': '// Stores projects.\n/** What can be stored. */\nexport interface Storage {\n  readonly save: (name: string) => void;\n  readonly load: (id: string) => string;\n}\nexport const VERSION = 1;\n',
};
for (const [f, s] of Object.entries(FILES)) {
  mkdirSync(path.join(dir, 'repo', path.dirname(f)), { recursive: true });
  writeFileSync(path.join(dir, 'repo', f), s);
}
const git = (...args) => execFileSync('git', args, { cwd: path.join(dir, 'repo'), encoding: 'utf8' });
git('init', '-q');
git('add', '.');
git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'base');

const CONFIG = { repoDir: 'repo', root: '.', base: 'HEAD', proposal: 'proposal.json', draft: 'draft', containers: [{ id: 'service', label: 'Service', paths: ['src'] }] };
function extract(proposal) {
  writeFileSync(path.join(dir, 'config.json'), JSON.stringify(CONFIG));
  writeFileSync(path.join(dir, 'proposal.json'), JSON.stringify(proposal));
  const r = spawnSync('node', [path.join(skill, 'extract.mjs'), path.join(dir, 'config.json')], { encoding: 'utf8' });
  return { status: r.status, problems: r.stderr.trim(), facts: r.status === 0 ? JSON.parse(r.stdout) : null };
}
function build(facts, review) {
  writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(facts));
  writeFileSync(path.join(dir, 'review.json'), JSON.stringify(review));
  const r = spawnSync('node', [path.join(skill, 'build.mjs'), dir], { encoding: 'utf8' });
  return { status: r.status, problems: r.stderr.trim(), said: r.stdout, page: r.status === 0 ? JSON.parse(readFileSync(path.join(dir, 'page/review.json'), 'utf8')) : null };
}
const EXPORTS = { title: 'Exports', features: [{ id: 'export', title: 'Export a project', nodes: ['dir:src/exports', 'src/api/routes/post-export.ts'] }] };
const onMap = (t) => (typeof t === 'string' ? [t] : [...(t.area ? [t.area] : []), ...(t.row ?? t.col ?? [t.body]).flatMap(onMap)]);

// The example in review-format.md, so the documented file is one the tool accepts.
const format = readFileSync(path.join(skill, 'review-format.md'), 'utf8');
const example = JSON.parse(format.split('## Map a proposal')[1].match(/```json\n([\s\S]*?)```/)[1]);

test('the documented example maps, and writes nothing to the repository', () => {
  const { status, problems, facts } = extract(example);
  assert.equal(status, 0, problems);
  assert.equal(facts.proposal, true);
  assert.equal(facts.nodes['src/exports/index.ts'].status, 'added');
  assert.equal(facts.nodes['src/api/app.ts'].status, 'changed');
  assert.equal(facts.nodes['src/api/legacy.ts'].status, 'removed');
  assert.equal(facts.nodes['src/storage/index.ts'].status, 'unchanged');
  assert.deepEqual(facts.nodes.service.pkgs.added, ['archiver']);
  assert.deepEqual(facts.edges.after.sort(), [
    ['src/api/app.ts', 'src/api/routes/post-export.ts', 0],
    ['src/api/app.ts', 'src/storage/index.ts', 0],
    ['src/api/routes/post-export.ts', 'src/exports/index.ts', 0],
    ['src/exports/index.ts', 'src/storage/index.ts', 1],
  ]);
  assert.equal(git('status', '--porcelain'), '');
});

test('removing a file something still imports is refused', () => {
  const { status, problems } = extract({ remove: ['src/api/legacy.ts'] });
  assert.equal(status, 1);
  assert.match(problems, /"src\/api\/legacy\.ts" is still imported by "src\/api\/app\.ts"/);
});

test('a proposal that does not fit the code is refused, naming each problem', () => {
  const { status, problems } = extract({
    add: { 'src/api/app.ts': { about: 'x' }, 'src/new.ts': { imports: ['src/nope.ts'] } },
    change: { 'src/gone.ts': {}, 'src/storage/index.ts': { drops: ['src/api/app.ts'] } },
    remove: ['src/never.ts'],
  });
  assert.equal(status, 1);
  assert.equal(problems.split('\n').length, 6, problems);
});

test('every proposed file must belong to a feature', () => {
  const { facts } = extract(example);
  const feature = (nodes) => ({ title: 'Exports', features: [{ id: 'export', title: 'Export a project', nodes }] });
  assert.equal(build(facts, feature(['dir:src/exports'])).problems, 'features: none names the proposed file "src/api/routes/post-export.ts"');
  assert.equal(build(facts, feature(['dir:src/exports', 'src/api/routes/post-export.ts'])).status, 0);
});

test('with no view file, the main map is drawn from the code', () => {
  const { facts } = extract(example);
  const { page, problems } = build(facts, { ...EXPORTS, externals: [{ id: 'ext:db', label: 'Database', kind: 'store' }], runtime: [{ from: 'dir:src/storage', to: 'ext:db', label: 'SQL' }] });
  assert.ok(page, problems);
  for (const way of ['portrait', 'landscape']) {
    const parts = onMap(page.map[way]);
    assert.deepEqual(new Set(parts), new Set(['service', 'dir:src/api', 'dir:src/exports', 'dir:src/storage', 'area:stores', 'ext:db']));
    assert.ok(parts.indexOf('dir:src/api') < parts.indexOf('dir:src/storage'), 'callers come first');
  }
});

// The project's own view, as review-format.md documents it.
const saved = format.split('## The project')[1].match(/^```json\n([\s\S]*?)^```/m)[1];
function withView(text, run) {
  const file = path.join(dir, 'repo/bamboo/architecture-view.md');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  try { return run(); } finally { rmSync(path.dirname(file), { recursive: true }); }
}

test('a view file lays the map out: a new part joins its folder, and one that has gone is named', () => {
  withView('# Architecture view\n\nWords for the agent.\n\n```json\n' + saved + '```\n', () => {
    const { facts } = extract(example);
    const { page, said, problems } = build(facts, { ...EXPORTS, externals: [{ id: 'ext:db', status: 'changed' }] });
    assert.ok(page, problems);
    assert.deepEqual(page.externals.find((x) => x.id === 'ext:db'), { id: 'ext:db', label: 'Database', kind: 'store', status: 'changed' });
    assert.ok(onMap(page.map.portrait).includes('dir:src/exports'));
    assert.match(said, /put in its folder's area: dir:src\/exports/);
    assert.match(said, /no longer in the code.*dir:src\/reports/);
  });
});

test('a view file that can only be read by the agent is fine; one the tools misread is refused', () => {
  withView(('# View\n\n```json \n' + saved + '```\n').replaceAll('\n', '\r\n'), () => assert.ok(onMap(build(extract(example).facts, { ...EXPORTS }).page.map.portrait).includes('area:stores')));
  withView('  ```json\n{}\n  ```\n', () => assert.match(extract(example).problems, /its json block can't be read/));
  withView('Show the map first.\n', () => assert.equal(extract(example).status, 0));
  withView('```json\n{ "layout": {} }\n```\n', () => assert.match(extract(example).problems, /unknown layout/));
});

const card = (over) => ({ id: 'find', at: 'dir:src/storage', title: 'Finding a project', what: 'Looks one up.', users: [['dir:src/exports', 'to read it']], calls: [{ name: 'find', takes: 'a name', does: 'Looks it up', returns: 'its id' }], code: ['src/storage/index.ts#Storage'], ...over });
function draft(change) {
  rmSync(path.join(dir, 'draft'), { recursive: true, force: true });
  cpSync(path.join(dir, 'repo'), path.join(dir, 'draft'), { recursive: true });
  const file = path.join(dir, 'draft/src/storage/index.ts');
  writeFileSync(file, change(readFileSync(file, 'utf8')));
}
const addFind = (s) => s.replace('  readonly load', '  /** Its id, by name. */\n  readonly find: (name: string) => string;\n  readonly load');

test('an interface is shown as today against the draft', () => {
  draft(addFind);
  const { facts } = extract(example);
  const { page, problems } = build(facts, { ...EXPORTS, interfaces: { cards: [card()] } });
  assert.ok(page, problems);
  assert.equal(page.interfaces.cards[0].status, 'changed');
  assert.deepEqual(page.interfaces.cards[0].code[0].lines, [
    [' ', 'export interface Storage {'],
    ['.', '  …'],
    ['+', '  /** Its id, by name. */'],
    ['+', '  readonly find: (name: string) => string;'],
    ['.', '  …'],
    [' ', '}'],
  ]);
  assert.match(readFileSync(path.join(dir, 'interfaces.md'), 'utf8'), /## What others use[\s\S]*### Finding a project\n\nChanged, in `src\/storage`: `find`\. Looks one up\./);
});

test('a card that does not match the draft is refused, and so is a change no card shows', () => {
  draft((s) => addFind(s) + '\nexport type ProjectId = string;\n');
  const { facts } = extract(example);
  const tell = (over, more) => build(facts, { ...EXPORTS, interfaces: { cards: [card(over)], ...more } }).problems;
  assert.match(tell(), /"src\/storage\/index\.ts#ProjectId" is new and no card shows it/);
  assert.equal(tell({}, { unshown: ['src/storage/index.ts#ProjectId'] }), '');
  assert.match(tell({ calls: [{ name: 'search', takes: 'x', does: 'x', returns: 'x' }] }), /"search" is not in its code/);
  assert.match(tell({ code: ['src/storage/index.ts#Nope'] }), /neither the draft nor today's code has "src\/storage\/index\.ts#Nope"/);
  draft((s) => s);
  assert.match(tell(), /is the same today/);
});

test('an export the draft drops is shown as removed, or refused if no card names it', () => {
  draft((s) => addFind(s).replace(/export const VERSION.*\n/, ''));
  const { facts } = extract(example);
  const made = (code) => build(facts, { ...EXPORTS, interfaces: { cards: [card(), ...(code ? [card({ id: 'gone', code, calls: [{ name: 'VERSION', does: 'Named the format', holds: 'a number' }] })] : [])] } });
  assert.match(made().problems, /#VERSION" would go and no card shows it/);
  const { page, problems } = made(['src/storage/index.ts#VERSION']);
  assert.ok(page, problems);
  assert.equal(page.interfaces.cards[1].status, 'removed');
  assert.deepEqual(page.interfaces.cards[1].code[0].lines, [['-', 'export const VERSION = 1;']]);
});

test('a declaration is every overload of a name, without a function body', () => {
  const f = 'export function f(a: string): void;\nexport function f(a: number): void;\nexport function f(a: unknown): void {\n  use(a);\n}\n';
  assert.deepEqual(declaration(f, 'f'), ['export function f(a: string): void;', 'export function f(a: number): void;', 'export function f(a: unknown): void']);
  assert.deepEqual(declaration('export async function g(\n  a: string,\n): Promise<{\n  b: string;\n}> {\n  return h(a);\n}\n', 'g'), ['export async function g(', '  a: string,', '): Promise<{', '  b: string;', '}>']);
  assert.deepEqual(declaration('export const k = (a: string) => {\n  use(a);\n};\n', 'k'), ['export const k = (a: string)']);
  assert.deepEqual(declaration('export const k = (go: () => void): string => run(go);\n', 'k'), ['export const k = (go: () => void): string']);
  assert.deepEqual(declaration('export function f(a: string): string { return a; }\n', 'f'), ['export function f(a: string): string']);
  assert.deepEqual(declaration('export class C extends B {\n  readonly n = 1;\n  constructor(a: string) {\n    super(a);\n  }\n  get(id: string): string {\n    return id;\n  }\n  size() { return 1; }\n}\n', 'C'), ['export class C extends B {', '  readonly n = 1;', '  constructor(a: string)', '  get(id: string): string', '  size()', '}']);
  assert.deepEqual(declaration('def m(a: str) -> int:\n    return 1\n', 'm'), ['def m(a: str) -> int']);
  assert.deepEqual(declaration('export const n = {\n  a: 1,\n};\n', 'n'), ['export const n = {', '  a: 1,', '};']);
});

test('an added member starts at its own comment, not its neighbour\'s', () => {
  const member = (n) => ['  /**', `   * Does ${n}.`, '   */', `  ${n}(): void;`];
  const lines = diffLines(['interface X {', ...member('b'), '}'], ['interface X {', ...member('a'), ...member('b'), '}']);
  assert.deepEqual(lines, [[' ', 'interface X {'], ...member('a').map((s) => ['+', s]), ['.', '  …'], [' ', '}']]);
});

test('a map that would hide a box is refused', () => {
  const { facts } = extract(example);
  const tell = (tree) => build(facts, { ...EXPORTS, map: { portrait: tree, landscape: tree } }).problems;
  assert.match(tell({ area: 'area:some', label: 'Some', body: { row: ['dir:src/api', 'dir:src/storage'] } }), /"dir:src\/api" is inside "service", which is not an area on the map/);
  assert.match(tell({ area: 'service', label: 'Service', plain: true, body: 'dir:src/api' }), /"service" is a real part, so it can't be plain/);
});

test('every way of exporting counts', () => {
  const source = "import type T from './t';\nexport { a, b as c } from './a';\nexport type {\n  D,\n} from './d';\nexport * from './e';\nconst f = 1;\nexport { f };\nexport let g = 1;\nexport function* h(): Iterable<string> {\n  yield 'x';\n}\nexport const enum I {\n  One,\n}\n";
  assert.deepEqual(Object.fromEntries(exportsOf(source)), {
    g: ['export let g = 1;'],
    h: ['export function* h(): Iterable<string>'],
    I: ['export const enum I {', '  One,', '}'],
    a: ["export { a } from './a';"],
    c: ["export { b as c } from './a';"],
    D: ["export type { D } from './d';"],
    f: ['const f = 1;', 'export { f };'],
    "* from './e'": ["export * from './e';"],
  });
  assert.equal(declaration(source, 'T'), null);
});
