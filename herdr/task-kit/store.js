// What the tab knows. Module code runs once, so this is one copy; `turned` draws the tab anew.
import { exec, home, openOverlay, run, setShared, shared, theme } from 'herdr';
import { model } from './model.js';
import place from './place.js';
import { L } from './words.js';

export const SELF = 'task-kit';
const TURN = 'task-kit.turn';

// m: the tasks as model() makes them. look: the last answer when there is no board or nothing has been read yet. threads: address → thread.
export const store = { m: null, look: null, error: null, busy: false, asked: 0, synced: 0, threads: {}, here: null };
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
  store.m = a.tasks ? model(a) : null;
  turned();
}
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
let counting = null;
export const threads = () => (counting ??= ask('threads').then(a => {
  if (JSON.stringify(a) === JSON.stringify(store.threads)) return;
  store.threads = a;
  turned();
}, () => {}).finally(() => (counting = null)));

// The tab is fresh while somebody sees it: the computer is asked every few seconds, GitHub every two minutes. `wanted`: it is seen now.
const [LOOK, THREADS, SYNC] = [3000, 4000, 120000];
export function keepFresh(cx, wanted) {
  let [seen, counted, cwd] = [false, 0, null];
  cx.timer.every(500, () => {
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

export const showBoard = only => openOverlay({ mod: SELF, kind: 'dialog', frame: 'none', width: 0.96, height: 0.93, props: { role: 'board', only } });
