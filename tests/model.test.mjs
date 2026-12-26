// What the tab and the page in the browser share: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, board, doing, filters, issues, model, newest, parts, search, sections, sign, tiles } from '../herdr/task-kit/model.js';

const task = (repo, number, title, more = {}) => ({ id: `${repo}${number}`, url: `https://github.com/ann/${repo}/issues/${number}`, repo: `ann/${repo}`, number, title, open: true, status: null, labels: [], parent: null, card: null, column: null, updated: `2026-12-${10 + number}T00:00:00Z`, ...more });
const look = {
  projects: [{ name: 'shop', repo: 'ann/Shop' }, { name: 'site', repo: 'ann/site' }],
  board: { columns: [{ name: 'Later', role: 'later' }, { name: 'Ideas', role: null }, { name: 'In progress', role: 'doing' }, { name: 'Waiting', role: 'waiting' }, { name: 'Done', role: 'done' }] },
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
test('one column can be chosen, and only then what is closed is shown', () => {
  const m = model(look);
  assert.deepEqual(tiles(m).map(c => [c.id, c.n]), [['waiting', 0], ['doing', 1], ['later', 0], ['', 1], ['Ideas', 0], ['done', 1]]);
  assert.deepEqual(sections(m, null, 'done').map(c => c.tasks.map(t => t.number)), [[4]]);
  assert.deepEqual(sections(m, 'shop', 'later').map(c => [c.name, c.tasks.length]), [['Later', 0]]);
  // Opened again on GitHub, its card still among the closed: it must not vanish.
  const again = model({ ...look, tasks: [task('site', 4, 'Opened again', { card: 'b', column: 'Done' })] });
  assert.deepEqual(sections(again).map(c => [c.name, c.tasks.length]), [['Waiting', 0], ['Done', 1]]);
});
test('over the whole window the columns stand as on GitHub', () => {
  const m = model(look);
  assert.deepEqual(board(m).map(c => [c.id, c.tasks.length]), [['', 1], ['later', 0], ['Ideas', 0], ['doing', 1], ['waiting', 0], ['done', 1]]);
  assert.deepEqual(board(m, 'site').flatMap(c => c.tasks.map(t => t.number)), [4]);
  assert.deepEqual(board(m, null, 'PAY money').flatMap(c => c.tasks.map(t => t.number)), [1]);
});
test('only a card can wait for the person', () => {
  const m = model(look);
  const of = more => sign(task('shop', 9, 'x', more), m)[0];
  assert.deepEqual([of({ card: 'z', column: 'Waiting' }), of({ status: 'In review' }), of({ status: 'Ready' }), of({}), of({ open: false, status: 'In progress' }), of({ card: 'z', column: 'Done' })], ['waiting', 'doing', 'next', 'later', 'done', 'later']);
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
