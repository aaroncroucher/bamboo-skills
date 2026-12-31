// The main map: areas that are always open, so what each holds is on the map itself.
//
// A map is a tree of { "row": [...] }, { "col": [...] }, { "area", "label", "body", "plain"? } and
// node ids, once for a phone (portrait) and once for a wide screen (landscape).
const row = (...x) => ({ row: x });
const col = (...x) => ({ col: x });
const area = (id, label, body, plain) => ({ area: id, label, body, ...(plain ? { plain } : {}) });
const PER_ROW = { portrait: 3, landscape: 5 };
const MOST_BOXES = 45; // beyond this, a phone can't show the areas' contents

const kidsOf = (t) => (typeof t === 'string' ? [] : t.row ?? t.col ?? (t.body ? [t.body] : []));
export function walk(t, see) { see(t); kidsOf(t).forEach((x) => walk(x, see)); }
const chunk = (list, n) => list.reduce((out, x, i) => (i % n ? out.at(-1).push(x) : out.push([x]), out), []);
const grid = (list, n) => col(...chunk(list, n).map((r) => row(...r)));
const clean = (label) => label.replace(/\/$/, '');

/** A map drawn from the code alone, for a project that hasn't said how it wants its own. */
export function defaultMap(facts, externals, runtime) {
  const N = facts.nodes;
  const isTest = (id) => (N[id].kind === 'file' ? N[id].test : N[id].tests || (N[id].children.length > 0 && N[id].children.every(isTest)));
  const kids = (id) => N[id].children.filter((c) => !isTest(c));
  const dirs = (id) => kids(id).filter((c) => N[c].kind !== 'file');
  // A folder made mostly of folders is a layer: what it holds matters more than the folder.
  const isLayer = (id) => dirs(id).length >= 3 && dirs(id).length >= kids(id).length / 2;
  const within = (id, box) => { for (let n = N[id]; n; n = N[n.parent]) if (n.id === box) return true; return false; };
  // Callers before what they call, by how many of their neighbours each uses and is used by.
  const inOrder = (ids) => {
    const own = (f) => ids.find((id) => within(f, id));
    const uses = new Set(facts.edges.after.map(([a, b]) => [own(a), own(b)]).filter(([a, b]) => a && b && a !== b).map((e) => e.join('\t')));
    const score = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const e of uses) { const [a, b] = e.split('\t'); score[a]++; score[b]--; }
    return [...ids].sort((a, b) => score[b] - score[a]);
  };
  const boxes = (id) => kids(id).reduce((n, c) => n + (isLayer(c) ? boxes(c) : 1), 0);
  const open = (id, n) => {
    const all = inOrder(N[id].children);
    const layers = all.filter(isLayer);
    const folders = all.filter((c) => N[c].kind !== 'file' && !isLayer(c));
    const files = all.filter((c) => N[c].kind === 'file');
    const parts = [...(folders.length ? [grid(folders, n)] : []), ...(files.length ? [grid(files, n)] : [])];
    return area(id, clean(N[id].label), col(...parts, ...layers.map((c) => open(c, n))));
  };

  const parts = N.system.children;
  const checks = parts.filter((id) => isTest(id) || id === facts.catchAll);
  const opened = [];
  let room = MOST_BOXES;
  const lines = (id) => N[id].stats.linesAfter;
  for (const id of parts.filter((p) => !checks.includes(p) && kids(p).length > 1).sort((a, b) => lines(b) - lines(a))) {
    if (boxes(id) <= room) { opened.push(id); room -= boxes(id); }
  }
  const shut = parts.filter((id) => !checks.includes(id) && !opened.includes(id));
  const stores = externals.filter((x) => x.kind === 'store').map((x) => x.id);
  const callsIn = (x) => x.kind === 'person' || runtime.some((r) => r.from === x.id) || !runtime.some((r) => r.to === x.id);
  const users = externals.filter((x) => x.kind !== 'store' && callsIn(x)).map((x) => x.id);
  const called = externals.filter((x) => x.kind !== 'store' && !callsIn(x)).map((x) => x.id);

  const groups = (n) => ({
    top: [['area:users', 'Who uses it', users], ['area:parts', 'Other parts', shut]].filter((g) => g[2].length).map(([id, l, ids]) => area(id, l, grid(ids, n), true)),
    middle: inOrder(opened).map((id) => open(id, n === 1 ? PER_ROW.landscape : n)),
    end: [['area:stores', 'Stored in', stores], ['area:called', 'Calls out to', called], ['area:checks', 'Checks and tooling', checks]].filter((g) => g[2].length).map(([id, l, ids]) => area(id, l, grid(ids, n), true)),
  });
  // Many boxes fill a phone better in wider rows.
  const tall = groups(MOST_BOXES - room > 18 ? PER_ROW.portrait + 1 : PER_ROW.portrait);
  const wide = groups(1);
  return {
    portrait: col(...tall.top, ...tall.middle, ...(tall.end.length ? [row(...tall.end)] : [])),
    landscape: row(...[wide.top, wide.middle, wide.end].filter((g) => g.length).map((g) => col(...g))),
  };
}

/** The project's saved map, made to fit this code: gone parts leave it, new ones join their folder's area. */
export function fitMap(map, facts, known) {
  const N = facts.nodes;
  const gone = new Set();
  const fit = (t) => {
    if (typeof t === 'string') { if (known.has(t)) return t; gone.add(t); return null; }
    if (t.area) {
      const body = fit(t.body);
      if (!t.area.startsWith('area:') && !known.has(t.area)) { gone.add(t.area); return body; }
      return body && { ...t, body };
    }
    const key = t.row ? 'row' : 'col';
    const items = t[key].map(fit).filter(Boolean);
    return items.length ? { ...t, [key]: items } : null;
  };
  const joined = new Set();
  const out = { ...(map.quiet ? { quiet: map.quiet.filter((id) => known.has(id)) } : {}) };
  for (const way of ['portrait', 'landscape']) {
    const tree = fit(map[way]);
    if (!tree) throw new Error(`map.${way}: nothing on it is in this code`);
    const seen = new Set();
    walk(tree, (t) => seen.add(typeof t === 'string' ? t : t.area));
    walk(tree, (t) => {
      if (!t.area || t.area.startsWith('area:')) return;
      const fresh = N[t.area].children.filter((id) => !seen.has(id));
      if (!fresh.length) return;
      fresh.forEach((id) => { if (!(N[id].kind === 'file' && N[id].test)) joined.add(id); });
      t.body = col(...chunk(fresh, PER_ROW[way]).map((r) => row(...r)), ...(t.body.col ?? [t.body]));
    });
    out[way] = tree;
  }
  return { map: out, gone: [...gone], joined: [...joined] };
}

/** What is wrong with a map, as a list of problems. */
export function checkMap(map, facts, known) {
  const problems = [];
  const on = {};
  const N = facts.nodes;
  for (const way of ['portrait', 'landscape']) {
    const seen = (on[way] = new Set());
    if (!map[way]) { problems.push(`map.${way}: missing`); continue; }
    const open = new Set(['system']);
    walk(map[way], (t) => { if (t.area && N[t.area]) open.add(t.area); });
    // Only what an open area holds is on the main map; anything else would silently not be drawn.
    const reach = (id) => { if (N[id] && N[id].parent && !open.has(N[id].parent)) problems.push(`map.${way}: "${id}" is inside "${N[id].parent}", which is not an area on the map`); };
    walk(map[way], (t) => {
      if (typeof t === 'string') {
        if (!known.has(t)) problems.push(`map.${way}: unknown node "${t}"`);
        if (seen.has(t)) problems.push(`map.${way}: "${t}" appears twice`);
        seen.add(t);
        reach(t);
      } else if (t.area) {
        if (!t.area.startsWith('area:') && !known.has(t.area)) problems.push(`map.${way}: unknown node "${t.area}"`);
        reach(t.area);
        if (t.plain && N[t.area]) problems.push(`map.${way}: "${t.area}" is a real part, so it can't be plain; only an "area:" group can`);
        if (!t.label) problems.push(`map.${way}: "${t.area}" has no label`);
        if (!t.body) problems.push(`map.${way}: "${t.area}" has no body`);
      } else if (!t.row && !t.col) problems.push(`map.${way}: a part is neither a row, a column nor an area`);
    });
  }
  for (const id of new Set([...(on.portrait ?? []), ...(on.landscape ?? [])])) if (!on.portrait?.has(id) || !on.landscape?.has(id)) problems.push(`map: "${id}" is in only one arrangement`);
  return problems;
}
