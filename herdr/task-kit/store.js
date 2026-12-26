// What the tab knows. Module code runs once, so this is one copy; `turned` draws the tab anew.
import { closeOverlay, exec, home, openOverlay, run, setShared, shared, theme } from 'herdr';
import { changed, effect, model } from './model.js';
import place from './place.js';
import { L } from './words.js';

export const SELF = 'task-kit';
const TURN = 'task-kit.turn';

// m: the tasks as model() makes them. look: the last answer when there is no board or nothing has been read yet. threads: address → thread.
// giving: the task an agent is being started for, refused: address → why it was not. read: tasks of strangers the person has read. board: the overlay with the wide board.
// pending: address → what a press has made of the task while GitHub does not know it yet. changes: how many have come through. deleted: addresses that lead nowhere now.
// undo: the task closed by the last press and the way back, for a few seconds.
export const store = { undo: null, giving: null, refused: new Map(), read: new Set(), board: null, pending: new Map(), changes: 0, deleted: new Set(), m: null, look: null, error: null, busy: false, asked: 0, synced: 0, threads: {}, here: null };
let turn = 0;
export const turned = () => setShared(TURN, ++turn);
export const watch = () => shared(TURN);

export async function ask(question, data = {}, timeout = 60000) {
  const line = ['ask', JSON.stringify({ ask: question, ...data })];
  let out;
  try {
    out = await exec(place.program, line, { timeout }).catch(() => exec('task-kit', line, { timeout }));
  } catch {
    throw new Error(L('The program does not answer. Put the tab in anew: task-kit herdr', 'Программа не отвечает. Поставь вкладку заново: task-kit herdr'));
  }
  let answer;
  try {
    answer = JSON.parse(out.stdout);
  } catch {
    throw new Error(out.stderr.trim().split('\n').at(-1) || L('The program did not answer', 'Программа не ответила'));
  }
  if (answer.error) throw new Error(answer.error);
  return answer;
}

export function take(a) {
  if (a.same) return;
  store.look = a;
  draw();
}
function draw() {
  store.m = store.look.tasks ? model(changed(store.look, store.pending)) : null;
  turned();
}
// A task that may be known from its own answer only, as it is after the last press.
export const now = t => ({ ...t, ...store.pending.get(t.url) });
// The person has changed a task by hand. It is shown at once and taken back when GitHub refuses; one after another, so the last press wins.
// The menu and the board over the window end with their overlay, and what they wait for ends with them: so the tab does it (keepFresh).
const line = [];
export function change(task, question, data = {}) {
  const { url } = task;
  const patch = effect(task, store.m, question, data);
  const back = task.card && task.column ? ['move', { to: task.column }] : ['reopen'];
  store.undo = task.open && !patch.open && !patch.gone ? { task: { ...task, ...patch }, title: task.title, dropped: Boolean(data.dropped), back, at: Date.now() } : null;
  store.pending.set(url, patch);
  draw();
  const mine = () => store.pending.get(url) === patch && store.pending.delete(url);
  line.push(async () => {
    try {
      const a = await ask(question, { url, ...data });
      mine();
      if (question === 'delete') store.deleted.add(url);
      store.changes++;
      wrong(null);
      take(a);
    } catch (e) {
      mine();
      draw();
      wrong(e);
    }
  });
}
export const undo = () => store.undo && change(store.undo.task, ...store.undo.back);
const wrong = e => {
  if (e?.message === store.error) return;
  store.error = e?.message ?? null;
  turned();
};
let looking = null;
// What is kept on this computer: it costs a few milliseconds, and an agent may have changed it just now.
export const look = () => (looking ??= ask('look', store.m ? { have: store.m.stamp } : {}).then(take, wrong).finally(() => {
  looking = null;
  store.asked = Date.now();
}));
let syncing = null;
// GitHub is asked anew, unless somebody has asked within `older` milliseconds.
export function sync(older = 0) {
  return (syncing ??= (async () => {
    store.busy = true;
    turned();
    try {
      take(await ask('sync', { older, ...(store.m ? { have: store.m.stamp } : {}) }));
      wrong(null);
    } catch (e) {
      wrong(e);
    }
    store.busy = false;
    store.synced = Date.now();
    syncing = null;
    turned();
  })());
}
export async function act(question, data) {
  const a = await ask(question, data);
  take(a);
  return a;
}
// Who does it is chosen in the menu of the chat, which herdr-kit opens for us; the answer comes in kit.given.
export function give(task) {
  store.refused.delete(task.url);
  if ((shared('kit.takes') ?? []).includes('agent')) please('agent', { ask: task.url, tree: store.m.start === 'herdr' });
  else store.refused.set(task.url, L('This needs a newer herdr-kit: herdr-kitd update', 'Нужен herdr-kit поновее: herdr-kitd update'));
}
// The thread opens as soon as it is there.
async function begin({ ask: url, agent, model, effort, worktree }) {
  if (store.giving) return;
  store.giving = url;
  turned();
  try {
    const a = await act('start', { url, agent, model, effort, worktree, stranger: store.read.has(url) });
    if (store.board) closeOverlay(store.board);
    store.board = null;
    if (a.thread) openThread(a.thread);
  } catch (e) {
    store.refused.set(url, e.message);
  }
  store.giving = null;
  turned();
}
let counting = null;
export const threads = () => (counting ??= ask('threads').then(a => {
  if (JSON.stringify(a) === JSON.stringify(store.threads)) return;
  store.threads = a;
  turned();
}, () => {}).finally(() => (counting = null)));

// The tab is fresh while somebody sees it: the computer is asked every few seconds, GitHub every two minutes. `wanted`: it is seen now.
const [LOOK, THREADS, SYNC, UNDO] = [3000, 4000, 120000, 8000];
export function keepFresh(cx, wanted) {
  let [seen, counted, cwd] = [false, 0, null];
  let working = false;
  let given = shared('kit.given')?.at ?? 0;
  cx.timer.every(100, () => {
    const g = shared('kit.given');
    if (g && g.at > given) {
      given = g.at;
      if (store.m && /^https:\/\/github\.com\//.test(g.ask)) cx.spawn(() => begin(g));
    }
    if (working || !line.length) return;
    working = true;
    cx.spawn(async () => {
      while (line.length) await line.shift()();
      working = false;
    });
  });
  cx.timer.every(500, () => {
    if (store.undo && Date.now() - store.undo.at > UNDO) {
      store.undo = null;
      turned();
    }
    const now = wanted();
    if (!now) return (seen = false);
    const first = !seen;
    seen = true;
    if (first || Date.now() - store.asked > LOOK) look();
    if (first || Date.now() - counted > THREADS) {
      counted = Date.now();
      threads();
    }
    if (store.look?.board && (first || Date.now() - store.synced > SYNC)) sync(first ? 60000 : SYNC / 2);
    const at = shared('kit.here')?.cwd ?? null;
    if (at === cwd) return;
    cwd = at;
    if (at) ask('here', { cwd: at }).then(h => cwd === at && ((store.here = h.repo ? h : null), turned()), () => {});
  });
}

// To herdr-kit: { what: "thread", row: { id } } or { what: "words", row: { text } }.
const please = (what, row) => {
  setShared('kit.do', { what, row, at: Date.now() });
  run('kit.do');
};
export const openThread = id => please('thread', { id });
export const tell = text => please('words', { text });
export const browse = url => exec(place.program, ['open', ...(url ? [url] : [])], { timeout: 30000 }).catch(wrong);
export const outside = url => exec(...(home()[0] === '/' ? ['sh', ['-c', 'if command -v open >/dev/null 2>&1; then open "$1"; else xdg-open "$1"; fi', 'sh', url]] : ['rundll32', ['url.dll,FileProtocolHandler', url]])).catch(() => {});

const light = c => [1, 3, 5].reduce((s, i, n) => s + parseInt(c.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][n], 0) > 120;
// Light words mean a dark page.
export const dark = () => light(theme().foreground);

// sure: straight to the question whether to delete it.
export const showMenu = (task, sure = false) => openOverlay({ mod: SELF, kind: 'popup', width: 268, props: { role: 'menu', sure, task: { url: task.url, open: task.open, card: task.card, column: task.column, parent: task.parent, status: task.status } } });
export const showBoard = only => (store.board = openOverlay({ mod: SELF, kind: 'dialog', frame: 'none', width: 0.96, height: 0.93, props: { role: 'board', only } }));
