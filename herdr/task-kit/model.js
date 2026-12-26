// What the tasks mean for a window, apart from any drawing: the tab in Herdr and the page in the browser both run this file. tests/model.test.mjs checks it.

// Does `work` for the newest value at once, and one at a time: what came in between is passed over.
export function newest(work) {
  let [next, waits, busy] = [null, false, false];
  return async value => {
    [next, waits] = [value, true];
    if (busy) return;
    busy = true;
    try {
      while (waits) {
        waits = false;
        await work(next);
      }
    } finally {
      busy = false;
    }
  };
}
// How long ago: [number, "now" | "min" | "hour" | "day" | "month"].
export function ago(then, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - then) / 60000));
  if (min < 1) return [0, 'now'];
  if (min < 60) return [min, 'min'];
  if (min < 1440) return [Math.floor(min / 60), 'hour'];
  if (min < 1440 * 60) return [Math.floor(min / 1440), 'day'];
  return [Math.floor(min / 1440 / 30), 'month'];
}

// The colours GitHub names for a column: on dark, on light.
const TINT = { GRAY: ['#9198a1', '#6e7781'], BLUE: ['#4493f8', '#0969da'], GREEN: ['#3fb950', '#1a7f37'], YELLOW: ['#d29922', '#9a6700'], ORANGE: ['#db6d28', '#bc4c00'], RED: ['#f85149', '#cf222e'], PINK: ['#db61a2', '#bf3989'], PURPLE: ['#ab7df8', '#8250df'] };
export const tint = (color, dark) => (TINT[color] ?? TINT.GRAY)[dark ? 0 : 1];

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
// The answer to "look" with every task beside its project, its column and what is under it.
export function model(look) {
  const known = new Map(look.projects.map(p => [p.repo.toLowerCase(), p]));
  const tasks = look.tasks.map(t => {
    const project = known.get(t.repo.toLowerCase())?.name ?? null;
    const ref = `${project ?? t.repo.split('/')[1]}#${t.number}`;
    return { ...t, project, place: project ?? t.repo, ref, at: Date.parse(t.updated) || 0, words: [t.title, ref, t.repo, ...t.labels.map(l => l[0])].join(' ').toLowerCase() };
  });
  const at = new Map(tasks.map(t => [t.url, t]));
  const under = new Map();
  for (const t of tasks) if (t.parent) under.set(t.parent, [...(under.get(t.parent) ?? []), t]);
  const columns = look.board.columns.map(c => ({ ...c, tasks: tasks.filter(t => t.card && t.column === c.name) }));
  for (const c of columns) if (c.role === 'done') c.tasks.sort((a, b) => b.at - a.at);
  const lost = tasks.filter(t => t.card && !t.column);
  if (lost.length) columns.unshift({ name: null, color: 'GRAY', role: null, tasks: lost });
  return { ...look, tasks, at, under, columns };
}
// The columns as the person needs them: what waits for them comes first, what is closed last. An empty “waiting” stays: it is an answer too.
const ORDER = ['waiting', 'doing', 'next', 'later', null, 'done'];
export function sections(m, project = null) {
  return m.columns.map(c => ({ ...c, tasks: c.tasks.filter(t => (!project || t.project === project) && (c.role === 'done' || t.open)) }))
    .filter(c => c.tasks.length || c.role === 'waiting')
    .sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
}
// How many cards each project has on the board: only those are worth a filter.
export const filters = m => m.projects.map(p => ({ name: p.name, n: m.tasks.filter(t => t.card && t.open && t.project === p.name).length })).filter(p => p.n);
// The open issues of one repository: [{ task, depth, kids, open }], subtasks under their task when it is open.
export function issues(m, repo, open) {
  const all = m.tasks.filter(t => t.open && same(t.repo, repo)).sort((a, b) => b.at - a.at);
  const here = new Set(all.map(t => t.url));
  const out = [];
  const put = (task, depth, seen) => {
    const kids = (m.under.get(task.url) ?? []).filter(k => k.open && !seen.has(k.url));
    out.push({ task, depth, kids: kids.length, open: open.has(task.url) });
    if (open.has(task.url)) for (const k of kids) put(k, depth + 1, new Set([...seen, k.url]));
  };
  for (const t of all) if (!t.parent || !here.has(t.parent)) put(t, 0, new Set([t.url]));
  return out;
}
// Every word must be there; what stands on the board comes first, then what is open.
export function search(m, words) {
  const all = words.toLowerCase().split(/\s+/).filter(Boolean);
  const weight = t => (t.card ? 2 : 0) + (t.open ? 1 : 0);
  return m.tasks.filter(t => all.every(w => t.words.includes(w))).sort((a, b) => weight(b) - weight(a) || b.at - a.at);
}
// What a thread does, in one word: the command `kit threads` says it in its own.
export const doing = thread => (!thread ? null : thread.state === 'working' || thread.state === 'new' ? 'works' : thread.state === 'asks the user' ? 'asks' : thread.state === 'broke off' ? 'broke' : 'rests');
