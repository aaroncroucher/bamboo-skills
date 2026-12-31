// The drafted interfaces of a proposal: turns the cards in review.json into what the page shows,
// with each declaration read from the draft and compared with the code at `base`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// The later lines of a /** comment */ sit one column in from its first.
const indent = (s) => s.length - s.trimStart().length - (/^\s+\*/.test(s) ? 1 : 0);
const isComment = (s) => /^\s*(\/\*|\*|\/\/|#(?!\[)|""")/.test(s);
const EXPORTED = /^export (?:default |declare |abstract |async )*(?:interface|type|class|function|const|enum) (\w+)/;
const KEYWORD = '(?:interface|type|class|function|func|fn|def|const|let|var|enum|struct|trait|protocol|record)';

/** A top-level declaration, with the comment above it, by indentation: the code must be formatted. */
export function declaration(source, name) {
  const lines = source.split('\n');
  const start = lines.findIndex((s) => new RegExp(`^\\S.*\\b${KEYWORD}\\*? (?:\\([^)]*\\) )?${name}\\b|^${KEYWORD} (?:\\([^)]*\\) )?${name}\\b`).test(s) && !isComment(s));
  if (start < 0) return null;
  let end = start;
  while (end + 1 < lines.length && (/^\s/.test(lines[end + 1]) || /^[)}\]>|]/.test(lines[end + 1]) || (lines[end + 1] === '' && /^\s/.test(lines[end + 2] ?? '')))) end++;
  let top = start;
  while (top > 0 && isComment(lines[top - 1])) top--;
  return lines.slice(top, end + 1);
}

/** What changed between two declarations; an unchanged run becomes one line of "…". */
export function diffLines(a, b) {
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const all = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { all.push([' ', a[i]]); i++; j++; }
    else if (i < a.length && (j === b.length || len[i + 1][j] >= len[i][j + 1])) all.push(['-', a[i++]]);
    else all.push(['+', b[j++]]);
  }
  // Keep what encloses a change, so it is clear what it belongs to.
  const keep = new Set();
  const at = (k) => indent(all[k][1]);
  all.forEach(([s, text], k) => {
    if (s === ' ' || !text.trim()) { if (s !== ' ') keep.add(k); return; }
    keep.add(k);
    let depth = at(k);
    for (let u = k - 1; u >= 0 && depth > 0; u--) {
      if (!all[u][1].trim() || isComment(all[u][1]) || at(u) >= depth) continue;
      depth = at(u); keep.add(u);
      for (let d = k + 1; d < all.length; d++) if (at(d) === depth && /^\s*[)}\]>]/.test(all[d][1])) { keep.add(d); break; } else if (all[d][1].trim() && at(d) <= depth) break;
    }
  });
  const out = [];
  all.forEach((l, k) => { if (keep.has(k)) out.push(l); else if (out.length && out.at(-1)[0] !== '.') out.push(['.', ' '.repeat(at(k)) + '…']); });
  if (out.at(-1)?.[0] === '.') out.pop();
  return out;
}

/** Cards as the page draws them. Problems are added to `problems`; the cards are then not to be used. */
export function compileInterfaces(interfaces, { config, from, top }, known, problems) {
  const draft = config.draft && path.resolve(from, config.draft);
  const root = config.root && config.root !== '.' ? config.root.replace(/\/+$/, '') + '/' : '';
  const cache = new Map();
  const once = (key, read) => { if (!cache.has(key)) cache.set(key, read()); return cache.get(key); };
  const before = (file) => once('b' + file, () => { try { return execFileSync('git', ['show', `${config.base}:${root}${file}`], { cwd: top, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }); } catch { return ''; } });
  const after = (file) => once('a' + file, () => { const f = path.join(draft, root, file); return existsSync(f) ? readFileSync(f, 'utf8') : null; });
  const shown = new Set(interfaces.unshown ?? []);
  const files = new Set();

  function codeOf(ref, where) {
    if (typeof ref !== 'string') {
      if (!ref.name || !ref.diff) { problems.push(`${where}: code written by hand needs a name and a diff`); return null; }
      const lines = ref.diff.split('\n').map((s) => [/^[+-]/.test(s) ? s[0] : ' ', s.slice(1)]);
      return { name: ref.name, status: lines.every(([s]) => s === '+') ? 'added' : 'changed', lines };
    }
    const [file, name] = ref.split('#');
    if (!draft) { problems.push(`${where}: "${ref}" needs \`draft\` in config.json`); return null; }
    shown.add(ref); files.add(file);
    if (after(file) === null) { problems.push(`${where}: the draft has no file "${file}"`); return null; }
    const now = declaration(after(file), name ?? '');
    if (!name || !now) { problems.push(`${where}: the draft has no "${name}" in "${file}"`); return null; }
    const was = declaration(before(file), name);
    if (was && was.join('\n') === now.join('\n')) { problems.push(`${where}: "${ref}" is the same today`); return null; }
    return { name, status: was ? 'changed' : 'added', lines: was ? diffLines(was, now) : now.map((s) => ['+', s]) };
  }

  const cards = (interfaces.cards ?? []).map((c) => {
    const where = `interfaces.${c.id ?? '?'}`;
    for (const k of ['id', 'at', 'title', 'what']) if (!c[k]) problems.push(`${where}: no ${k}`);
    if (c.kind && c.kind !== 'define') problems.push(`${where}: kind is "define" or left out`);
    for (const id of [c.at, ...(c.users ?? []).map((u) => u[0]), ...(c.uses ?? []).map((u) => u[0])]) if (id && !known.has(id)) problems.push(`${where}: unknown node "${id}"`);
    if (!(c.users ?? []).length) problems.push(`${where}: nothing uses it`);
    const code = (c.code ?? []).map((ref) => codeOf(ref, where)).filter(Boolean);
    if (!(c.code ?? []).length) problems.push(`${where}: no code`);
    if (!(c.calls ?? []).length) problems.push(`${where}: no calls`);
    const words = code.flatMap((k) => [k.name, ...k.lines.map((l) => l[1])]).join('\n');
    const calls = (c.calls ?? []).map((k) => {
      const keys = c.kind === 'define' ? ['who', 'says', 'when'] : k.holds ? ['does', 'holds'] : ['takes', 'does', 'returns'];
      for (const key of ['name', ...keys]) if (!k[key]) problems.push(`${where}: a call has no ${key}`);
      if (c.kind !== 'define' && code.length === (c.code ?? []).length && !words.toLowerCase().includes(String(k.name).toLowerCase())) problems.push(`${where}: "${k.name}" is not in its code`);
      return { n: k.name, io: keys.map((key) => [key[0].toUpperCase() + key.slice(1), k[key]]) };
    });
    const status = c.status ?? (code.length && code.every((k) => k.status === 'added') ? 'added' : 'changed');
    return { id: c.id, at: c.at, title: c.title, kind: c.kind, what: c.what, status, users: c.users ?? [], uses: c.uses ?? [], calls, call: calls.map((k) => k.n).join(', '), code };
  });
  // A file named by a card may not change in a way no card shows.
  for (const file of files) for (const s of (after(file) ?? '').split('\n')) {
    const name = s.match(EXPORTED)?.[1];
    if (!name || shown.has(`${file}#${name}`)) continue;
    if (declaration(after(file), name)?.join('\n') !== declaration(before(file), name)?.join('\n')) problems.push(`interfaces: "${file}#${name}" changed and no card shows it; add it to a card or to unshown`);
  }
  cards.sort((a, b) => (a.kind === 'define') - (b.kind === 'define')); // what others use, then what they define
  return { cards, offers: interfaces.offers ?? {} };
}

export const GROUPS = {
  use: ['What others use', 'Calls others make, and data they read.'],
  define: ['What others define', "Written once by others, in their own folders, and read by the module that asks for it. Nobody else calls these."],
};

/** The same cards as markdown, to keep beside the architecture doc. */
export function interfacesDoc({ cards }, title) {
  const nameOf = (id) => id.replace(/^(dir|ext):/, '');
  const list = (l) => l.map(([id, why]) => `\`${nameOf(id)}\`${why ? ` (${why})` : ''}`).join(', ');
  const out = [`# Drafted interfaces: ${title}`, '', 'What each module would offer the others: every signature that is new or changes, today against the draft, with what stays the same left out as `…`. Only signatures exist. The plan may refine one, and says where it does.'];
  let last = '';
  for (const c of cards) {
    const group = c.kind ?? 'use';
    if (group !== last) out.push('', `## ${GROUPS[group][0]}`, '', GROUPS[group][1]);
    last = group;
    out.push('', `### ${c.title}`, '', `${c.status === 'added' ? 'New' : 'Changed'}, in \`${nameOf(c.at)}\`: ${c.calls.map((k) => `\`${k.n}\``).join(', ')}. ${c.what}`, '');
    out.push(`- ${c.kind === 'define' ? 'Defined by' : 'Used by'}: ${list(c.users)}`);
    if (c.uses.length) out.push(`- Uses: ${list(c.uses)}`);
    out.push('', '```diff', c.code.map((k) => k.lines.map(([s, t]) => ((s === '.' ? ' ' : s) + t).trimEnd()).join('\n')).join('\n\n'), '```');
  }
  return out.join('\n') + '\n';
}
