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
  for (const c of columns) {
    if (c.role === 'done') c.tasks.sort((a, b) => b.at - a.at);
    // The rest stands as on GitHub: the upper one is the next. Of ideas the newest are looked for.
    if (c.role === 'idea') c.tasks.sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || b.number - a.number);
  }
  const lost = tasks.filter(t => t.card && !t.column);
  if (lost.length) columns.unshift({ name: null, color: 'GRAY', role: null, tasks: lost });
  return { ...look, tasks, at, under, columns };
}
// The sign of a task: where its card stands, else what its own status says. [sign, colour]. Only a card can wait for the person: a review inside a project is not theirs.
const SIGN = { waiting: 'RED', doing: 'YELLOW', todo: 'BLUE', idea: 'PURPLE', idle: 'GRAY', done: 'GREEN' };
export function sign(t, m) {
  if (!t.open) return ['done', SIGN.done];
  const c = t.card && m.columns.find(c => c.name === t.column);
  if (c?.role && c.role !== 'done') return [c.role, c.color];
  const s = (t.status ?? '').toLowerCase();
  const is = /progress|doing|review|в работе|делает|провер/.test(s) ? 'doing' : /next|ready|дальше/.test(s) ? 'todo' : 'idle';
  return [is, SIGN[is]];
}

// The columns as the person needs them: what waits for them comes first, what is closed last. `only`: the one the person has chosen, empty or not.
// Closed tasks are many and nobody waits for them: they come only when asked for. An open one left among them is shown.
const ORDER = ['waiting', 'doing', 'todo', null, 'idea', 'done'];
const wordsOf = text => text.toLowerCase().split(/\s+/).filter(Boolean);
const has = (t, all) => all.every(w => t.words.includes(w));
const nameOf = c => c.role ?? c.name ?? '';
const ordered = (m, project) => m.columns.map(c => ({ ...c, id: nameOf(c), tasks: c.tasks.filter(t => (!project || t.project === project) && (c.role === 'done' || t.open)) })).sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
export function sections(m, project = null, only = null) {
  const all = ordered(m, project);
  if (only !== null) return all.filter(c => c.id === only);
  return all.map(c => (c.role === 'done' ? { ...c, tasks: c.tasks.filter(t => t.open) } : c)).filter(c => c.tasks.length || c.role === 'waiting');
}
// The columns as they stand on GitHub, for a place that is wide enough. `words`: only the cards that have them all.
export function board(m, project = null, words = '') {
  const all = wordsOf(words);
  return m.columns.map(c => ({ ...c, id: nameOf(c), tasks: c.tasks.filter(t => (!project || t.project === project) && (c.role === 'done' || t.open) && has(t, all)) }));
}
// The same columns as a row of counts to choose from.
export const tiles = (m, project = null) => ordered(m, project).map(({ id, name, role, color, tasks }) => ({ id, name, role, color, n: tasks.length }));
// Ideas, the newest first. Null: this board has no column for them.
export function ideas(m, project = null) {
  const c = m.columns.find(c => c.role === 'idea');
  return c ? c.tasks.filter(t => t.open && (!project || t.project === project)) : null;
}
// How many cards each project has on the board: only those are worth a filter. `of`: true counts ideas alone, false all but them.
export function filters(m, of = null) {
  const idea = m.columns.find(c => c.role === 'idea')?.name;
  const mine = t => t.card && t.open && (of === null || idea === undefined || (t.column === idea) === of);
  return m.projects.map(p => ({ name: p.name, n: m.tasks.filter(t => mine(t) && t.project === p.name).length })).filter(p => p.n);
}
// Tasks with what is under them, when that is unfolded: [{ task, depth, kids, open }]. { made } in place of `kids`: so many are done and lie in the task itself.
export function nested(m, tasks, open) {
  const out = [];
  const put = (task, depth, seen) => {
    const kids = (m.under.get(task.url) ?? []).filter(k => k.open && !seen.has(k.url));
    const wide = open.has(task.url) && kids.length > 0;
    out.push({ task, depth, kids: kids.length, open: wide });
    if (!wide) return;
    for (const k of kids) put(k, depth + 1, new Set([...seen, k.url]));
    if (task.done) out.push({ task, depth: depth + 1, made: task.done });
  };
  for (const t of tasks) put(t, 0, new Set([t.url]));
  return out;
}
// The open issues of one repository, subtasks under their task.
export function issues(m, repo, open) {
  const all = m.tasks.filter(t => t.open && same(t.repo, repo)).sort((a, b) => b.at - a.at);
  const here = new Set(all.map(t => t.url));
  return nested(m, all.filter(t => !t.parent || !here.has(t.parent)), open);
}
// The text of a task cut at its headings, so that one can be jumped to: [{ title, level, text }]. What stands before the first has no title.
export function parts(text) {
  const out = [{ title: null, level: 0, lines: [] }];
  const links = [];
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const inside = fence;
    if (f && !fence) fence = f[1];
    else if (f && f[1].startsWith(fence) && !f[2].trim()) fence = null;
    const h = !inside && !f && /^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    if (h) out.push({ title: h[2].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]|__/g, ''), level: h[1].length, lines: [line] });
    else out.at(-1).lines.push(line);
    if (!inside && !f && /^ {0,3}\[[^\]]+\]:\s*\S/.test(line)) links.push(line);
  }
  // An address given once for the whole text is known in every part.
  return out.filter(p => p.title || p.lines.some(l => l.trim())).map(({ lines, ...p }) => ({ ...p, text: [...lines, ...(links.length ? ['', ...links.filter(l => !lines.includes(l))] : [])].join('\n') }));
}
// Every word must be there; what stands on the board comes first, then what is open.
export function search(m, words) {
  const all = wordsOf(words);
  const weight = t => (t.card ? 2 : 0) + (t.open ? 1 : 0);
  return m.tasks.filter(t => has(t, all)).sort((a, b) => weight(b) - weight(a) || b.at - a.at);
}
export const threadAt = (threads, url) => threads[url] ?? threads[url.toLowerCase()];
// What a thread does, in one word: the command `kit threads` says it in its own.
export const doing = thread => (!thread ? null : thread.state === 'working' || thread.state === 'new' ? 'works' : thread.state === 'asks the user' ? 'asks' : thread.state === 'broke off' ? 'broke' : 'rests');

// Where the person can put a task by hand: [{ ask, to, role, color, name, on }], `ask` and `to` are for the program. A subtask without a card has no column: it is open or done. A name of null is said by the window.
export function choices(t, m) {
  if (!t.card && t.parent) return [{ ask: 'reopen', role: 'idle', color: SIGN.idle, name: null, on: t.open }, { ask: 'done', role: 'done', color: SIGN.done, name: null, on: !t.open }];
  const all = m.columns.filter(c => c.name !== null).map(({ name, role, color }) => ({ ask: 'move', to: name, role, color, name, on: t.open ? t.column === name : role === 'done' }));
  return all.some(c => c.role === 'done') ? all : [...all, { ask: 'done', role: 'done', color: SIGN.done, name: null, on: !t.open }];
}
// How a closed one is opened again: with a card it goes back among what is to do, for among the closed nobody would look for it.
export function again(t, m) {
  const to = t.card && ['todo', 'doing', 'idea'].map(r => m.columns.find(c => c.role === r)).find(Boolean);
  return to ? ['move', { to: to.name }] : ['reopen'];
}
// An idea becomes a task by one step: into the column of what is to do. Null: it is no idea, or there is no such column.
export const decided = (t, m) => (t.open && t.card && m.columns.find(c => c.name === t.column)?.role === 'idea' ? m.columns.find(c => c.role === 'todo')?.name ?? null : null);
// What such a press makes of the task: shown at once, while GitHub is still being told.
export function effect(t, m, ask, { to } = {}) {
  const end = m.columns.find(c => c.role === 'done')?.name;
  if (ask === 'delete') return { gone: true };
  if (ask === 'first') return { open: true, card: t.card ?? 'new', column: m.columns.find(c => c.role === 'todo')?.name ?? t.column, first: true };
  if (ask === 'off') return { card: null, column: null };
  if (ask === 'reopen') return { open: true };
  if (ask === 'done' || to === end) return { open: false, ...(t.card || to ? { card: t.card ?? 'new', column: end ?? t.column } : {}) };
  return { open: true, card: t.card ?? 'new', column: to };
}
// The answer to "look" with such presses in it: { address → effect }. The task above counts along.
export function changed(look, pending) {
  if (!look.tasks || !pending.size) return look;
  const above = new Map();
  const tasks = look.tasks.flatMap(t => {
    const p = pending.get(t.url);
    if (!p) return [t];
    const now = { ...t, ...p };
    const by = above.get(t.parent) ?? [0, 0];
    above.set(t.parent, [by[0] + (now.gone ? -!t.open : t.open - now.open), by[1] - (now.gone ? 1 : 0)]);
    return now.gone ? [] : [now];
  });
  tasks.sort((a, b) => Boolean(b.first) - Boolean(a.first));
  return { ...look, tasks: tasks.map(t => (above.has(t.url) ? { ...t, done: t.done + above.get(t.url)[0], total: t.total + above.get(t.url)[1] } : t)) };
}

// A public reply from someone outside the project cannot speak for its owner.
export const decision = comments => comments.findLast(c => c.stranger === false);

export function taskList(m, words, filter, order, threads) {
  const all = wordsOf(words);
  const waiting = m.columns.find(c => c.role === 'waiting');
  const list = m.tasks.filter(t => {
    if (!has(t, all)) return false;
    if (filter === 'wait') return t.open && waiting && t.column === waiting.name;
    if (filter === 'open') return t.open;
    if (filter === 'work') return threadAt(threads, t.url);
    return true;
  });
  if (order === 'date') list.sort((a, b) => b.at - a.at);
  if (order === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
  return list;
}
