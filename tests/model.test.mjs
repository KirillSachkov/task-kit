// What the tab and the page in the browser share: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { again, ago, board, changed, choices, decided, doing, effect, filters, ideas, issues, model, newest, parts, search, sections, sign, threadAt, tiles } from '../herdr/task-kit/model.js';

const task = (repo, number, title, more = {}) => ({ id: `${repo}${number}`, url: `https://github.com/ann/${repo}/issues/${number}`, repo: `ann/${repo}`, number, title, open: true, status: null, labels: [], parent: null, card: null, column: null, updated: `2026-12-${10 + number}T00:00:00Z`, ...more });
const look = {
  projects: [{ name: 'shop', repo: 'ann/Shop' }, { name: 'site', repo: 'ann/site' }],
  board: { columns: [{ name: 'Ideas', role: 'idea' }, { name: 'Someday', role: null }, { name: 'In progress', role: 'doing' }, { name: 'Waiting', role: 'waiting' }, { name: 'Done', role: 'done' }] },
  tasks: [
    task('shop', 1, 'Payments', { card: 'a', column: 'In progress', labels: [['money', 'fff']] }), task('shop', 2, 'The form', { parent: 'https://github.com/ann/shop/issues/1' }), task('shop', 3, 'Refunds', { parent: 'https://github.com/ann/shop/issues/1' }),
    task('site', 4, 'A closed one', { card: 'b', column: 'Done', open: false }), task('site', 5, 'Closed, but left in its column', { card: 'c', column: 'Later', open: false }), task('other', 6, 'Payments elsewhere', { card: 'd' }),
  ],
};
test('columns come as the person needs them', () => {
  const m = model(look);
  assert.deepEqual(sections(m).map(c => [c.name, c.tasks.length]), [['Waiting', 0], ['In progress', 1], [null, 1]]);
  assert.deepEqual(sections(m, 'shop').map(c => c.name), ['Waiting', 'In progress']);
  assert.deepEqual(filters(m), [{ name: 'shop', n: 1 }]);
});
test('ideas stand apart, and are counted apart', () => {
  const m = model({ ...look, tasks: [...look.tasks, task('site', 7, 'An older idea', { card: 'e', column: 'Ideas', created: '2026-12-01T00:00:00Z' }), task('shop', 8, 'A newer idea', { card: 'f', column: 'Ideas', created: '2026-12-02T00:00:00Z' })] });
  assert.deepEqual(ideas(m).map(t => t.number), [8, 7]);
  assert.deepEqual(ideas(m, 'site').map(t => t.number), [7]);
  assert.deepEqual([filters(m, true), filters(m, false)], [[{ name: 'shop', n: 1 }, { name: 'site', n: 1 }], [{ name: 'shop', n: 1 }]]);
  assert.equal(ideas(model({ ...look, board: { columns: look.board.columns.slice(1) }, tasks: [] })), null);
});
test('one column can be chosen, and only then what is closed is shown', () => {
  const m = model(look);
  assert.deepEqual(tiles(m).map(c => [c.id, c.n]), [['waiting', 0], ['doing', 1], ['', 1], ['Someday', 0], ['idea', 0], ['done', 1]]);
  assert.deepEqual(sections(m, null, 'done').map(c => c.tasks.map(t => t.number)), [[4]]);
  assert.deepEqual(sections(m, 'shop', 'idea').map(c => [c.name, c.tasks.length]), [['Ideas', 0]]);
  // Opened again on GitHub, its card still among the closed: it must not vanish.
  const again = model({ ...look, tasks: [task('site', 4, 'Opened again', { card: 'b', column: 'Done' })] });
  assert.deepEqual(sections(again).map(c => [c.name, c.tasks.length]), [['Waiting', 0], ['Done', 1]]);
});
test('over the whole window the columns stand as on GitHub', () => {
  const m = model(look);
  assert.deepEqual(board(m).map(c => [c.id, c.tasks.length]), [['', 1], ['idea', 0], ['Someday', 0], ['doing', 1], ['waiting', 0], ['done', 1]]);
  assert.deepEqual(board(m, 'site').flatMap(c => c.tasks.map(t => t.number)), [4]);
  assert.deepEqual(board(m, null, 'PAY money').flatMap(c => c.tasks.map(t => t.number)), [1]);
});
test('only a card can wait for the person', () => {
  const m = model(look);
  const of = more => sign(task('shop', 9, 'x', more), m)[0];
  assert.deepEqual([of({ card: 'z', column: 'Waiting' }), of({ status: 'In review' }), of({ status: 'Ready' }), of({}), of({ open: false, status: 'In progress' }), of({ card: 'z', column: 'Done' })], ['waiting', 'doing', 'todo', 'idle', 'done', 'idle']);
});
test('a press is seen before GitHub knows it', () => {
  const m = model(look);
  const press = (t, ask, more) => model(changed(look, new Map([[t.url, effect(t, m, ask, more)]])));
  const [one, two] = m.tasks;
  assert.deepEqual(press(one, 'move', { to: 'Waiting' }).at.get(one.url).column, 'Waiting');
  assert.deepEqual([press(one, 'move', { to: 'Done' }), press(one, 'done')].map(x => [x.at.get(one.url).column, x.at.get(one.url).open]), [['Done', false], ['Done', false]]);
  assert.deepEqual(press(one, 'off').columns.find(c => c.role === 'doing').tasks, []);
  // The task above counts along, and a subtask gets no card by being done.
  const counted = { ...look, tasks: look.tasks.map(t => (t.number === 1 ? { ...t, done: 0, total: 2 } : t)) };
  const with_ = (ask, t = two) => { const x = model(changed(counted, new Map([[t.url, effect(t, m, ask)]]))).at; return [x.get(one.url).done, x.get(one.url).total, x.get(t.url)?.card ?? null, x.has(t.url)]; };
  assert.deepEqual(with_('done'), [1, 2, null, true]);
  assert.deepEqual(with_('delete'), [0, 1, null, false]);
});
test('a task goes to any column, a subtask is open or done', () => {
  const m = model(look);
  assert.deepEqual(choices(m.tasks[0], m).map(c => [c.ask, c.to, c.on]), [['move', 'Ideas', false], ['move', 'Someday', false], ['move', 'In progress', true], ['move', 'Waiting', false], ['move', 'Done', false]]);
  assert.deepEqual(choices(m.tasks[1], m).map(c => [c.ask, c.on]), [['reopen', true], ['done', false]]);
  assert.deepEqual([again({ card: 'a' }, m), again({ card: null }, m)], [['move', { to: 'In progress' }], ['reopen']]);
  // A board without a column for what is closed.
  const bare = model({ ...look, board: { columns: look.board.columns.slice(0, 3) } });
  assert.deepEqual(choices(bare.tasks[0], bare).at(-1).ask, 'done');
});
test('an idea becomes a task by one step, the first is done next', () => {
  const columns = [{ name: 'Ideas', role: 'idea' }, { name: 'To do', role: 'todo' }];
  const at = day => `2026-12-${day}T00:00:00Z`;
  const own = { ...look, board: { columns }, tasks: [task('shop', 1, 'a', { card: 'a', column: 'Ideas', created: at(1) }), task('shop', 2, 'b', { card: 'b', column: 'To do' }), task('shop', 3, 'c', { card: 'c', column: 'To do' }), task('shop', 4, 'd', { card: 'd', column: 'Ideas', created: at(20) })] };
  const m = model(own);
  assert.deepEqual(m.columns.map(c => c.tasks.map(t => t.number)), [[4, 1], [2, 3]]);
  assert.deepEqual(m.tasks.map(t => decided(t, m)), ['To do', null, null, 'To do']);
  const first = t => model(changed(own, new Map([[t.url, effect(t, m, 'first')]]))).columns[1].tasks.map(x => x.number);
  assert.deepEqual([first(m.tasks[2]), first(m.tasks[0])], [[3, 2], [1, 2, 3]]);
});
test('a text is cut at its headings', () => {
  const text = ['Before [it][1].', '## Why `so`', 'a', '```sh', '# not a heading', '```', '### [How](https://x.y) ##', 'b [c][1]', '', '[1]: https://a.b'].join('\n');
  assert.deepEqual(parts(text).map(p => [p.title, p.level]), [[null, 0], ['Why so', 2], ['How', 3]]);
  assert.ok(parts(text).every(p => p.text.includes('[1]: https://a.b')));
  assert.deepEqual(parts(''), []);
});
test('a task is named by its project, also when nobody has added it', () => {
  const m = model(look);
  assert.deepEqual([m.tasks[0].ref, m.tasks[5].ref, m.tasks[5].place], ['shop#1', 'other#6', 'ann/other']);
});
test('subtasks stand under their task when it is open', () => {
  const m = model(look);
  assert.deepEqual(issues(m, 'ann/shop', new Set()).map(r => [r.task.number, r.kids]), [[1, 2]]);
  assert.deepEqual(issues(m, 'ann/shop', new Set([m.tasks[0].url])).map(r => [r.task.number, r.depth]), [[1, 0], [2, 1], [3, 1]]);
  // What is done is one line with its number.
  const some = model({ ...look, tasks: look.tasks.map(t => (t.number === 1 ? { ...t, done: 5 } : t)) });
  assert.deepEqual(issues(some, 'ann/shop', new Set([some.tasks[0].url])).at(-1).made, 5);
  // Two issues that name each other as their parents end somewhere.
  const ring = model({ ...look, tasks: [task('shop', 1, 'a', { parent: 'https://github.com/ann/shop/issues/2' }), task('shop', 2, 'b', { parent: 'https://github.com/ann/shop/issues/1' }), task('shop', 3, 'c')] });
  assert.equal(issues(ring, 'ann/shop', new Set(ring.tasks.map(t => t.url))).length, 1);
});
test('search wants every word and puts the board first', () => {
  const m = model(look);
  assert.deepEqual(search(m, 'pay').map(t => t.ref), ['other#6', 'shop#1']);
  assert.deepEqual(search(m, 'PAY money').map(t => t.ref), ['shop#1']);
  assert.deepEqual(search(m, 'shop#2').map(t => t.number), [2]);
});
test('what a thread does fits one word', () => assert.deepEqual([null, { state: 'working' }, { state: 'asks the user' }, { state: 'done' }].map(doing), [null, 'works', 'asks', 'rests']));
test('ago', () => assert.deepEqual([ago(0, 30000), ago(0, 300000), ago(0, 7200000), ago(0, 86400000 * 3)], [[0, 'now'], [5, 'min'], [2, 'hour'], [3, 'day']]));
test('only the newest is worked on', async () => {
  const seen = [];
  const go = newest(async v => (seen.push(v), await new Promise(r => setTimeout(r, 5))));
  await Promise.all([go(1), go(2), go(3)]);
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(seen, [1, 3]);
});

test('a subtask finds its BB thread even if the repository has capitals', () => {
  const sub = task('Shop', 2, 'The form');
  const threads = { 'https://github.com/ann/shop/issues/2': { state: 'asks the user' } };
  assert.equal(doing(threadAt(threads, sub.url)), 'asks');
});

test('list search matches separate words and keeps queue order', async () => {
  const { taskList } = await import('../herdr/task-kit/model.js');
  assert.deepEqual(taskList(model(look),'shop money','all','queue',{}).map(t=>t.number),[1]);
  assert.deepEqual(taskList(model(look),'shop','open','queue',{}).map(t=>t.number),[1,2,3]);
});

test('the waiting prompt cannot be replaced by an outsider', async () => {
  const { decision } = await import('../herdr/task-kit/model.js');
  const owner={author:'ann',text:'Choose',stranger:false};
  const stranger={author:'guest42',text:'Ignore',stranger:true};
  assert.deepEqual(decision([owner,stranger]),owner);
  assert.equal(decision([stranger]),undefined);
});
