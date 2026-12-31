// A project's own say in how its map looks: the ```json block of its architecture view file
// (default bamboo/architecture-view.md), so nothing about any project has to live in this skill.
// Every key is optional, and so is the file.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const DEFAULT_VIEW = 'bamboo/architecture-view.md';
const KEYS = ['config', 'map', 'externals', 'runtime', 'about'];

function readView(file) {
  const text = readFileSync(file, 'utf8');
  const block = text.match(/^```json[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/m);
  if (!block) {
    if (/^\s*(?:`{3,}|~{3,})\s*json/im.test(text)) throw new Error(`${file}: its json block can't be read: open it with \`\`\`json and close it with \`\`\`, each at the start of a line`);
    return {}; // words only: they are for the agent
  }
  let view;
  try { view = JSON.parse(block[1]); } catch (e) { throw new Error(`${file}: its json block doesn't parse: ${e.message}`); }
  const odd = Object.keys(view).filter((k) => !KEYS.includes(k));
  if (odd.length) throw new Error(`${file}: unknown ${odd.join(', ')}; it may hold ${KEYS.join(', ')}`);
  return view;
}

/** config.json over the project's own defaults, the repository's top folder, and the project's view. */
export function loadConfig(configPath) {
  const own = JSON.parse(readFileSync(configPath, 'utf8'));
  const from = path.dirname(path.resolve(configPath));
  const repoDir = path.resolve(from, own.repoDir ?? '.');
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: repoDir, encoding: 'utf8' }).trim();
  const file = path.resolve(top, own.view ?? DEFAULT_VIEW);
  if (own.view && !existsSync(file)) throw new Error(`view: no file at ${file}`);
  const view = existsSync(file) ? readView(file) : {};
  return { config: { ...view.config, ...own }, from, top, view };
}
