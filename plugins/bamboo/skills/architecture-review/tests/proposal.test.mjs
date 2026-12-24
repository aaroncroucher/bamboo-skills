// The proposal half of extract.mjs and build.mjs, run for real against a small repository.
//
//   node --test plugins/bamboo/skills/architecture-review/tests/proposal.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'proposal-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const FILES = {
  'src/api/app.ts': "import './legacy';\nimport '../storage/index';\n",
  'src/api/legacy.ts': '// The old way in.\n',
  'src/storage/index.ts': '// Stores projects.\nexport {};\n',
};
for (const [f, s] of Object.entries(FILES)) {
  mkdirSync(path.join(dir, 'repo', path.dirname(f)), { recursive: true });
  writeFileSync(path.join(dir, 'repo', f), s);
}
const git = (...args) => execFileSync('git', args, { cwd: path.join(dir, 'repo'), encoding: 'utf8' });
git('init', '-q');
git('add', '.');
git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'base');

function extract(proposal) {
  const config = { repoDir: 'repo', root: '.', base: 'HEAD', proposal: 'proposal.json', containers: [{ id: 'service', label: 'Service', paths: ['src'] }] };
  writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  writeFileSync(path.join(dir, 'proposal.json'), JSON.stringify(proposal));
  const r = spawnSync('node', [path.join(skill, 'extract.mjs'), path.join(dir, 'config.json')], { encoding: 'utf8' });
  return { status: r.status, problems: r.stderr.trim(), facts: r.status === 0 ? JSON.parse(r.stdout) : null };
}
function build(facts, review) {
  writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(facts));
  writeFileSync(path.join(dir, 'review.json'), JSON.stringify(review));
  const r = spawnSync('node', [path.join(skill, 'build.mjs'), dir], { encoding: 'utf8' });
  return { status: r.status, problems: r.stderr.trim() };
}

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
