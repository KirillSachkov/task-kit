// The tasks in the browser, to look at, to give to an agent and to move, close or delete by hand; agents record them. The page asks the program (src/ask.rs) the same questions as the tab in Herdr; model.js is the tab's own.
import { taskList, decision, again, ago, board as columns, changed, choices, decided, doing, effect, filters, issues, model, search, sections, sign, threadAt, tiles, tint } from './model.js';

// The program writes its language into the page.
const ru = document.documentElement.lang === 'ru';
const L = (en, r) => (ru ? r : en);
const $ = id => document.getElementById(id);
// el('div.row', { onclick }, 'text', child)
const el = (kind, more = {}, ...kids) => {
  const [tag, ...names] = kind.split('.');
  const x = document.createElement(tag);
  if (names.length) x.className = names.join(' ');
  for (const [k, v] of Object.entries(more)) if (v !== undefined && (v !== false || k.startsWith('aria-'))) k.startsWith('on') ? (x[k] = v) : x.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v);
  x.append(...kids.flat(2).filter(k => k !== null && k !== undefined && k !== false));
  return x;
};
const draw = name => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  for (const one of ICON[name]) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', one);
    s.append(p);
  }
  return s;
};
const ICON = {
  edit: ['M15 5l4 4M4 20l5-1L21 7a2.83 2.83 0 0 0-4-4L5 15z'],
  chat: ['M20 3H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3v3l5-3h8a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Z', 'M7 9h10M7 13h6'],
  link: ['M9 15l6-6M10 6l2-2a5.66 5.66 0 1 1 8 8l-2 2M14 18l-2 2a5.66 5.66 0 1 1-8-8l2-2'],
  file: ['M21 11 12 20a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8'],
  right: ['m9 6 6 6-6 6'], down: ['m6 9 6 6 6-6'], left: ['m15 6-6 6 6 6'], x: ['M6 6l12 12', 'M18 6 6 18'], check: ['m5 12 5 5 9-10'], plus: ['M12 5v14', 'M5 12h14'], sync: ['M20 11a8 8 0 0 0-14.500-4L3 9.500', 'M3 4v5.500h5.500', 'M4 13a8 8 0 0 0 14.500 4l2.500-2.500', 'M21 20v-5.500h-5.500'], play: ['M7 4.500v15l12-7.500z'], copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'], out: ['M14 4h6v6', 'M20 4 10 14', 'M18 14v6H4V6h6'], box: ['M5 5h14v14H5z'], turn: ['M12 3a9 9 0 1 0 9 9'], contents: ['M4 6h16', 'M8 12h12', 'M8 18h12'], more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'], minus: ['M5 12h14'], up: ['M5 4h14', 'M12 20V9', 'M7 14l5-5 5 5'], trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v5', 'M14 11v5'] };
// How far a task is: the same signs as in the tab.
const SIGNS = { idea: '<path d="M5.800 11.200c0-1.300-2-2.200-2-4.700a4.200 4.200 0 0 1 8.400 0c0 2.500-2 3.400-2 4.700zM6.300 13.800h3.400"/>', idle: '<circle cx="8" cy="8" r="6" stroke-dasharray="2.2 1.57"/>', todo: '<circle cx="8" cy="8" r="6"/>', doing: '<circle cx="8" cy="8" r="6"/><path class="full" d="M8 4.500a3.500 3.500 0 0 1 0 7z"/>', waiting: '<path class="full" fill-rule="evenodd" d="M8 1.200a6.800 6.800 0 1 0 0 13.600A6.800 6.800 0 0 0 8 1.200zM7.100 4.200h1.800v4.800H7.100zM7.100 10.200h1.800v1.800H7.100z"/>', done: '<path class="full" fill-rule="evenodd" d="M8 1.200a6.800 6.800 0 1 0 0 13.600A6.800 6.800 0 0 0 8 1.200zM11.900 6.300 7.300 10.900 4.400 8l1.200-1.200 1.700 1.700 3.400-3.400z"/>' };
const icon = (name, press, title, more = {}) => el('button.icon', { onclick: press, title, 'aria-label': title, ...more }, draw(name));

// view: board | project. only: the project the board is narrowed to. repo: whose issues the second view shows. url: the task on the right. pending: address → what a press has made of the task while GitHub does not know it yet.
const state = { pending: new Map(), drag: null, m: null, look: null, view: 'board', only: null, repo: null, open: new Set(), words: '', url: null, whole: null, kept: new Map(), threads: {}, busy: false, syncing: false, start: false, agent: null, tree: false, sure: false, made: false, contents: false, column: null, error: null };
const night = matchMedia('(prefers-color-scheme: dark)');
const dot = color => el('span.dot', { style: `background:${color}` });
const mark = (name, color) => {
  const s = el('span.sign', { style: `color:${tint(color, night.matches)}` });
  s.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${SIGNS[name]}</svg>`;
  return s;
};
const signOf = t => mark(...sign(t, state.m));
const status = t => el('button.status', { type: 'button', title: L('Change the status', 'Сменить статус'), 'aria-label': L('Change the status', 'Сменить статус'), onclick: e => under(t, e) }, signOf(t));
const columnDot = c => (c.role ? mark(c.role, c.color) : dot(tint(c.color, night.matches)));

async function ask(question, data = {}) {
  let r;
  try {
    r = await fetch('/ask', { method: 'POST', body: JSON.stringify({ ask: question, ...data }) });
  } catch {
    throw new Error(L('The program has stopped. Start it again: task-kit open', 'Программа остановилась. Запусти снова: task-kit open'));
  }
  if (!r.ok) throw new Error(await r.text());
  const a = await r.json();
  if (a.error) throw new Error(a.error);
  return a;
}
let hush;
const say = text => {
  $('say').textContent = text;
  $('say').hidden = !text;
  clearTimeout(hush);
  if (text) hush = setTimeout(() => say(''), 4000);
};
const trouble = text => {
  $('trouble').textContent = text ?? '';
  $('trouble').hidden = !text;
};
const when = then => {
  const [n, unit] = ago(then);
  return unit === 'now' ? L('now', 'сейчас') : `${n} ${{ min: L('min', 'мин'), hour: L('h', 'ч'), day: L('d', 'дн'), month: L('mo', 'мес') }[unit]}`;
};
function take(a) {
  if (a.same) return;
  state.look = a;
  redraw();
}
function redraw() {
  state.m = state.look.tasks ? model(changed(state.look, state.pending)) : null;
  // What is being carried must stay under the hand.
  if (!state.drag) render();
}
const now = t => ({ ...t, ...state.pending.get(t.url) });
// Shown at once and taken back when GitHub refuses; one after another, so the last press wins.
let line = Promise.resolve();
function change(t, question, data = {}) {
  const { url } = t;
  const patch = effect(t, state.m, question, data);
  state.pending.set(url, patch);
  if (question === 'delete' && state.url === url) go(null)();
  redraw();
  const mine = () => state.pending.get(url) === patch && state.pending.delete(url);
  line = line.then(async () => {
    try {
      const a = await ask(question, { url, ...data });
      mine();
      state.kept.clear();
      trouble(null);
      take(a);
    } catch (e) {
      mine();
      trouble(e.message);
      redraw();
    }
    if (state.url) load(state.url);
  });
}
// The menu of a task beside what was pressed: another column, done, off the board, away for good.
function menu(t, x, y) {
  const box = $('menu');
  const close = () => box.hidePopover();
  const act = (question, data) => () => {
    close();
    change(t, question, data);
  };
  const row = (glyph, name, press, on = false, more = '', what = null) => el(`button${more}`, { role: 'menuitem', onclick: press }, el('span.glyph', {}, glyph), el('span', {}, name, what && el('small', {}, what)), on && draw('check'));
  const list = [
    ...choices(t, state.m).map(c => row(columnDot(c), c.name ?? (c.role === 'done' ? L('Done', 'Готово') : L('Open', 'Открыта')), c.on ? close : act(c.ask, c.to ? { to: c.to } : {}), c.on)), el('hr'),
    t.open && (t.card || !t.parent) && state.m.columns.some(c => c.role === 'todo') && row(draw('up'), L('Do it next', 'Поставить первой'), act('first')),
    t.open && row(draw('x'), L('Will not do', 'Не буду делать'), act('done', { dropped: true }), false, '', L('Closes, its text stays on GitHub', 'Закроется, текст останется на GitHub')),
    t.card && row(draw('minus'), L('Take off the board', 'Убрать с доски'), act('off'), false, '', L('Stays open in its project', 'Останется открытой в проекте')),
    row(draw('trash'), L('Delete…', 'Удалить…'), () => {
      box.replaceChildren(el('div.sure', {}, el('b', {}, L('Delete the task for good?', 'Удалить задачу навсегда?')), el('p', {}, L('Its text and comments go too, GitHub does not give them back. To keep them, choose “Will not do”.', 'Текст и комментарии тоже исчезнут, GitHub их не вернёт. Чтобы они остались, выбери «Не буду делать».')), el('div.acts', {}, el('button.plain.bad', { onclick: act('delete') }, L('Delete', 'Удалить')), el('button.plain', { onclick: close, autofocus: true }, L('Cancel', 'Отмена')))));
      placeMenu(box, x, y);
      box.querySelector('[autofocus]').focus();
    }, false, '.bad', L('For good, with its text', 'Навсегда, вместе с текстом')),
  ];
  popup(list, x, y);
}
function placeMenu(box, x, y) {
  Object.assign(box.style, { left: `${Math.max(8, Math.min(x, innerWidth - box.offsetWidth - 8))}px`, top: `${Math.max(8, Math.min(y, innerHeight - box.offsetHeight - 8))}px` });
}
function popup(list, x, y) {
  const box = $('menu');
  box.replaceChildren(...list.filter(Boolean));
  box.showPopover();
  box.scrollTop = 0;
  placeMenu(box, x, y);
  box.querySelector('button').focus();
}
const under = (t, e) => {
  e.preventDefault();
  e.stopPropagation();
  const r = e.currentTarget.getBoundingClientRect();
  menu(t, r.left, r.bottom + 4);
};
const byHand = t => ({ oncontextmenu: e => {
  e.preventDefault();
  menu(t, e.clientX, e.clientY);
} });

// --- What a task looks like in a list

const threadFor = url => threadAt(state.threads, url);
const live = thread => {
  const s = doing(thread);
  return s && el(`span.${s}`, {}, s === 'works' ? el('span.turn', {}, draw('turn')) : dot('currentColor'), { works: L('works', 'работает'), asks: L('asks you', 'спрашивает'), broke: L('broke off', 'прервался'), rests: window.currentThread !== undefined ? L('idle', 'неактивен') : L('has finished', 'закончил') }[s]);
};
const bar = t => t.total > 0 && el('span', {}, el('span.bar', {}, el('b', { style: `width:${(100 * t.done) / t.total}%` })), `${t.done}/${t.total}`);
const labels = (t, most) => [...t.labels.slice(0, most).map(([name, color]) => el('span', {}, dot(/^[0-9a-f]{6}$/i.test(color) ? `#${color}` : 'var(--dim)'), name)), t.labels.length > most && el('span', {}, `+${t.labels.length - most}`)];
const facts = (t, { place = true, column = false, fold = null } = {}) => el('div.facts', {}, el('span', {}, place ? t.place.split('/').at(-1) : `#${t.number}`), column && (t.column || !t.open) && el('span', {}, t.open ? t.column : L('closed', 'закрыта')), !place && t.status && el('span', {}, t.status), t.stranger && el('span.stranger', {}, L(`by ${t.author}`, `от ${t.author}`)), fold ? el('button.fold', { 'aria-label': L('Subtasks', 'Подзадачи'), 'aria-expanded': fold.open, onclick: fold.press }, draw(fold.open ? 'down' : 'right'), bar(t)) : bar(t), labels(t, 2), el('span.late', {}, live(threadFor(t.url)) ?? when(t.at)));
const at = url => (url ? `#/task/${encodeURIComponent(url)}` : '#/');
const go = url => () => (location.hash = at(url));

function card(t) {
  return el(`button.card${t.open ? '' : '.shut'}`, { onclick: go(t.url), 'aria-current': t.url === state.url, 'data-url': t.url, draggable: 'true', ...byHand(t), ondragstart: e => {
    state.drag = t;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/uri-list', t.url);
  }, ondragend: () => {
    state.drag = null;
    render();
  } }, el('div.name', {}, t.title), facts(t));
}
function column(c) {
  const list = c.tasks.slice(0, c.role === 'done' ? 30 : 300);
  return el(`section.column${list.length || c.role === 'waiting' ? '' : '.bare'}`, { 'aria-label': c.name ?? '', ...(c.name === null ? {} : { ondragover: e => {
    if (!state.drag) return;
    e.preventDefault();
    e.currentTarget.classList.add('goal');
  }, ondragleave: e => e.currentTarget.contains(e.relatedTarget) || e.currentTarget.classList.remove('goal'), ondrop: e => {
    const t = state.drag;
    e.preventDefault();
    state.drag = null;
    if (t && t.column !== c.name) change(t, 'move', { to: c.name });
    else render();
  } }) }, el('h2', {}, columnDot(c), c.name ?? L('Without a column', 'Без колонки'), el('i', {}, String(c.tasks.length))), el('div.cards', {}, list.map(card), !list.length && c.role === 'waiting' && el('div.empty', {}, L('Nothing needs you now.', 'Сейчас ничего не ждёт.'))));
}
const wide = matchMedia('(min-width: 761px)');
function board(m) {
  // On a wide screen the columns stand as on GitHub, on a phone what waits comes first and ideas only when asked for.
  return el('div.board', {}, (wide.matches ? columns(m, state.only) : sections(m, state.only, state.column).filter(c => c.role !== 'idea' || state.column === c.id)).map(column));
}
// A task in a list with the light line under it; what is unfolded stands below, one line each.
function rows(list, more = {}) {
  return el('div.list', {}, list.map(({ task: t, depth, kids, open, made }) => {
    const pad = { style: `padding-left:${8 + depth * 24}px` };
    if (made) return el('div.line.small', pad, el('button', { onclick: go(t.url) }, el('span.sign.quiet', {}, draw('check')), el('span.name', {}, L(`${made} done`, `Сделано ${made}`))));
    const fold = kids ? { open, press: () => {
      open ? state.open.delete(t.url) : state.open.add(t.url);
      render();
    } } : null;
    // A button may not hold a button, so a line is a link by its role.
    const open_ = { role: 'link', tabindex: 0, onkeydown: e => e.key === 'Enter' && e.target === e.currentTarget && go(t.url)(), ...byHand(t), onclick: e => e.target.closest('.fold, .status') || go(t.url)(), 'aria-current': t.url === state.url, 'data-url': t.url };
    if (depth && !t.total) return el('div.line.small', pad, el('div.press', open_, status(t), el('span.name', {}, t.title), el('small', {}, live(threadFor(t.url)) ?? t.status ?? when(t.at))));
    return el('div.line', pad, el('div.press', open_, status(t), el('div', {}, el('div.name', {}, t.title), facts(t, { ...more, fold }))));
  }));
}
function project(m) {
  if (!state.repo) return el('div.empty', {}, L('Add a project: task-kit project <folder>', 'Добавь проект: task-kit project <папка>'));
  const list = issues(m, state.repo, state.open);
  return list.length ? rows(list, { place: false, column: true }) : el('div.empty', {}, L('No open issues.', 'Открытых задач нет.'));
}
function found(m) {
  const list = search(m, state.words).slice(0, 200);
  return list.length ? rows(list.map(task => ({ task, depth: 0 })), { column: true }) : el('div.empty', {}, L('Nothing found among open tasks and the board.', 'Среди открытых задач и на доске ничего не нашлось.'));
}
function start() {
  if (state.look?.none !== 'board') return el('div.empty', {}, state.syncing || !state.look ? L('Asking GitHub…', 'Спрашиваю GitHub…') : L('GitHub has not answered yet.', 'GitHub ещё не ответил.'));
  return el('div.start', {}, el('h2', {}, L('Which board?', 'Какая доска?')), el('p', {}, L('Your tasks from all projects stand on one board of GitHub Projects. Ask your agent: “set my tasks up with task-kit”. It takes the board you have or makes a new private one, and adds your projects.', 'Задачи из всех проектов собираются на одной доске GitHub Projects. Попроси агента: «настрой мои задачи через task-kit». Он возьмёт готовую доску или создаст новую, закрытую, и добавит твои проекты.')));
}

// --- The whole page

const pill = (label, on, press, more = [], extra = {}) => el('button.pill', { type: 'button', 'aria-pressed': on, onclick: press, ...extra }, more, label);
function render() {
  const { m } = state;
  extras?.toolbar(m);
  const title = m?.board.title ?? L('Tasks', 'Задачи');
  $('title').textContent = title;
  document.title = title;
  $('sync').className = `icon${state.syncing ? ' turn' : ''}`;
  $('sync').title = `${L('Ask GitHub', 'Обновить с GitHub')}${m ? ` · ${when(m.at)}` : ''}`;
  for (const b of $('views').children) b.setAttribute('aria-selected', b.dataset.view === state.view);
  if (m && !m.projects.some(p => p.repo === state.repo)) state.repo = m.projects[0]?.repo ?? null;
  const known = m ? filters(m) : [];
  if (state.only && !known.some(p => p.name === state.only)) state.only = null;
  const only = name => () => {
    state.only = state.only === name ? null : name;
    render();
  };
  $('filter').replaceChildren(...(!m || state.words || state.view==='list' ? [] : state.view === 'board' ? (known.length > 1 ? known.map(p => pill([p.name, el('i', {}, String(p.n))], state.only === p.name, only(p.name))) : []) : m.projects.map(p => pill(p.name, state.repo === p.repo, () => {
    state.repo = p.repo;
    $('view').scrollTop = 0;
    render();
  }, [], { title: p.what ?? p.repo }))));
  // On a phone the columns stand one under another, so their counts are the way between them.
  const counts = m && !state.words && state.view === 'board' && !wide.matches ? tiles(m, state.only) : [];
  if (!counts.some(c => c.id === state.column)) state.column = null;
  $('tiles').hidden = !counts.length;
  $('tiles').replaceChildren(...counts.map(c => el('button', { 'aria-pressed': c.id === state.column, onclick: () => {
    state.column = c.id === state.column ? null : c.id;
    $('view').scrollTop = 0;
    render();
  } }, el('b', {}, columnDot(c), String(c.n)), el('span', {}, c.name ?? L('No column', 'Без колонки')))));
  // What is drawn anew keeps its place.
  const places = [...$('view').querySelectorAll('.cards')].map(c => c.scrollTop);
  const focus = document.activeElement?.dataset?.url;
  $('view').replaceChildren(!m ? start() : extras && state.view==='list' ? extras.list(m) : state.words ? found(m) : state.view === 'board' ? board(m) : project(m), ...(m?.failed ?? []).map(([repo, why]) => el('div.empty.bad', {}, L(`${repo} did not answer: ${why}`, `${repo} не отвечает: ${why}`))));
  $('view').querySelectorAll('.cards').forEach((c, i) => (c.scrollTop = places[i] ?? 0));
  if (focus) $('view').querySelector(`[data-url="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  task();
}

// --- One task

async function give(url, data) {
  if (state.busy) return;
  Object.assign(state, { busy: true, error: null });
  task();
  try {
    take(await ask('start', { url, ...data }));
    state.start = false;
    say(L('The agent is at work', 'Агент начал работу'));
    threads();
  } catch (e) {
    if (state.url === url) state.error = e.message;
    else say(e.message);
  }
  state.busy = false;
  task();
}
let request = 0;
async function load(url) {
  const ticket = ++request;
  try {
    const whole = await ask(extras ? 'detail' : 'task', { url, html: true });
    if (request !== ticket) return;
    state.kept.set(url, whole);
    if (state.url === url) state.whole = whole;
  } catch (e) {
    if (request === ticket && state.url === url) state.error = e.message;
  }
  if (state.url === url) task();
}
const copyFor = async url => {
  try {
    const { text } = await ask('text', { url });
    await navigator.clipboard.writeText(text);
    say(L('Copied. Paste it into the chat of your agent in the folder of the project.', 'Скопировано. Вставь в чат агента в папке проекта.'));
  } catch (e) {
    say(e.message);
  }
};
let shown = null;
function task() {
  const box = $('task');
  const { url, m, whole } = state;
  box.hidden = !url || !m;
  if (box.hidden) return (shown = null);
  const t = m.at.get(url) ?? (whole && now(whole.task));
  const top = shown === url ? box.scrollTop : 0;
  const held = document.activeElement?.dataset?.k;
  shown = url;
  const button = (kind, k, label, press, glyph) => el(`button.${kind}`, { onclick: press, disabled: Boolean(state.busy) || (k === 'go' && t.stranger && !state.sure), 'data-k': k }, state.busy && k === 'go' ? el('span.turn', {}, draw('turn')) : glyph && draw(glyph), label);
  const [out, ways, heads] = [[], [], []];
  if (state.error) out.push(el('div.bad', { role: 'alert' }, state.error));
  if (t) {
    const thread = threadFor(url);
    if (t.parent) out.push(el('button.up', { onclick: go(t.parent) }, L('Part of ', 'Часть задачи '), `«${m.at.get(t.parent)?.title ?? `#${t.parent.split('/').at(-1)}`}»`));
    out.push(el('h2', {}, t.title), el('div.facts', {}, el('span', {}, `${t.author}, ${when(Date.parse(t.created))}${L(' ago', ' назад')}`), el('button.column-of', { title: L('Change the status', 'Сменить статус'), onclick: e => under(t, e) }, signOf(t), t.open ? t.column ?? L('open', 'открыта') : L('closed', 'закрыта'), draw('down')), t.status && el('span', { title: L('The status of the issue itself: the project keeps it', 'Статус самого Issue: его ведёт проект') }, t.status), t.stranger && el('span.stranger', {}, L('a stranger', 'посторонний')), labels(t, 9)));
    if (thread && !extras) out.push(el('div.box.thread', {}, el('span.facts', { style: 'margin:0' }, live(thread)), el('span.gap', {}, document.documentElement.dataset.bb ? L('The thread is open in BB', 'Тред открыт в BB') : L('The thread is open in Herdr', 'Тред открыт в Herdr'))));
    const agent = !extras && t.open && !thread && m.start && m.agents.length > 0;
    if (!extras) out.push(el('div.acts', {}, agent && button(state.start ? 'plain' : 'main', 'start', L('Give to an agent', 'Отдать агенту'), () => {
      state.start = !state.start;
      task();
    }, 'play'), decided(t, m) ? button('plain', 'decide', decided(t, m), () => change(t, 'move', { to: decided(t, m) }), 'check') : t.open ? button('plain', 'done', L('Done', 'Готово'), () => change(t, 'done'), 'check') : button('plain', 'again', L('Open again', 'Открыть снова'), () => change(t, ...again(t, m)), 'sync'), button('plain', 'copy', L('Copy for an agent', 'Скопировать для агента'), () => copyFor(url), 'copy')));
    if (agent && state.start) {
      const chosen = state.agent ?? (m.agents.some(a => a.id === m.agent) ? m.agent : m.agents[0].id);
      const tick = (key, words) => el('label', {}, el('input', { type: 'checkbox', checked: state[key], onchange: e => {
        state[key] = e.target.checked;
        task();
      } }), el('span', {}, words));
      out.push(el('div.box', {}, el('div.pills', {}, m.agents.map(a => pill(a.name, a.id === chosen, () => {
        state.agent = a.id;
        task();
      }))), m.start === 'herdr' && tick('tree', L('In a git worktree of its own', 'В отдельном worktree')), t.stranger && tick('sure', L(`${t.author} has no say in this repository. I have read the text and give it to the agent.`, `${t.author} – посторонний в этом репозитории. Текст прочитан, можно отдать агенту.`)),
        el('div.acts', {}, button('main', 'go', L('Start', 'Начать'), () => give(url, { agent: chosen, worktree: state.tree, stranger: state.sure })))));
    }
    if (extras) out.push(...extras.actions(t, whole, thread))
    if (whole) {
      // The program has made this HTML itself: tags of the text are letters in it.
      const text = html => {
        const d = el('div.text');
        d.innerHTML = html;
        for (const a of d.querySelectorAll('a')) {
          if (/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/.test(a.href)) a.setAttribute('href', at(a.href));
          else Object.assign(a, { target: '_blank', rel: 'noreferrer' });
        }
        return d;
      };
      const part = (id, name, side, ...kids) => el('section.part', { id: `part-${id}` }, el('h3', {}, name, side), ...kids);
      const subs = whole.under.map(now).filter(u => !u.gone);
      if (subs.length) {
        // What is still to do comes first, what is done stays folded: a task may have dozens.
        const [left, made] = [subs.filter(u => u.open), subs.filter(u => !u.open)];
        const row = u => el(`div.press${u.open ? '' : '.shut'}`, { role: 'link', tabindex: 0, onkeydown: e => e.key === 'Enter' && e.target === e.currentTarget && go(u.url)(), ...byHand(u), onclick: go(u.url) }, status(u), el('span', {}, u.title), el('small', {}, bar(u), live(threadFor(u.url)) ?? (u.open ? (u.status ?? '') : '')));
        out.push(part('under', L('Subtasks', 'Подзадачи'), el('div.facts', {}, bar({ done: made.length, total: subs.length })), el('div.under', {}, left.map(row), made.length > 0 && el('button.shut', { 'data-k': 'made', 'aria-expanded': state.made, onclick: () => {
          state.made = !state.made;
          task();
        } }, draw(state.made ? 'down' : 'right'), el('span', {}, L(`${made.length} done`, `Сделано ${made.length}`))), state.made && made.map(row))));
        ways.push(['under', L('Subtasks', 'Подзадачи'), `${made.length}/${subs.length}`]);
      }
      const body = whole.body.trim() ? text(whole.body) : el('div.hint', {}, L('There is no text.', 'Текста нет.'));
      heads.push(...body.querySelectorAll('h1, h2, h3, h4'));
      heads.forEach((h, i) => (h.id = `part-h${i}`));
      out.push(part('text', L('Text', 'Описание'), null, body));
      ways.push(['text', L('Text', 'Описание')]);
      if (whole.comments.length) {
        const n = whole.comments.length + whole.earlier;
        ways.push(['said', L('Comments', 'Комментарии'), n]);
        out.push(part('said', L('Comments', 'Комментарии'), el('i', {}, String(n)), whole.earlier > 0 && el('div.hint', {}, L(`${whole.earlier} earlier ones are on GitHub.`, `Более ранние (${whole.earlier}) – на GitHub.`)), ...whole.comments.map(c => el('div.said', {}, el('div', {}, el('b', {}, c.author), c.stranger && el('span.stranger', {}, L('a stranger', 'посторонний')), when(Date.parse(c.at))), text(c.text)))));
      }
    }
  }
  // Every part of the task by its name, always in sight.
  const reach = id => () => {
    if (state.contents) {
      state.contents = false;
      task();
    }
    const to = $(`part-${id}`);
    if (to) box.scrollTo({ top: to.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.querySelector('.head').offsetHeight - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const least = Math.min(...heads.map(h => Number(h.tagName[1])));
  const nav = (ways.length > (extras ? 1 : 0) || heads.length > 1) && el('nav', { 'aria-label': L('Parts of the task', 'Разделы задачи') }, ways.map(([id, name, side]) => el('button', { onclick: reach(id), 'data-k': `way-${id}` }, name, side && el('i', {}, String(side)))), heads.length > 1 && icon('contents', () => {
    state.contents = !state.contents;
    task();
  }, L('Contents of the text', 'Содержание текста'), { 'aria-expanded': state.contents, 'data-k': 'contents' }));
  const list = state.contents && heads.length > 1 && el('div.heads', {}, heads.map((h, i) => el('button', { style: `padding-left:${10 + (Number(h.tagName[1]) - least) * 16}px`, onclick: reach(`h${i}`) }, h.textContent)));
  box.replaceChildren(el('div.head', {}, el('header', {}, icon('x', go(null), L('Close', 'Закрыть')), el('span', {}, t?.ref ?? ''), t && (!extras || !whole) && icon('more', e => under(t, e), L('Status, delete', 'Статус, удаление')), icon('out', () => window.open(url, '_blank', 'noreferrer'), L('Open on GitHub', 'Открыть на GitHub'))), nav, list), el('div.inner', {}, out.filter(Boolean)));
  box.scrollTop = top;
  if (held) box.querySelector(`[data-k="${held}"]`)?.focus({ preventScroll: true });
}

// --- Keeping fresh, keys, the address

let looked = 0;
async function look() {
  looked = Date.now();
  try {
    take(await ask('look', state.m ? { have: state.m.stamp } : {}));
    if (state.gone) trouble((state.gone = null));
  } catch (e) {
    state.gone = true;
    trouble(e.message);
  }
}
let synced = 0;
async function sync(older = 0) {
  if (state.syncing || !state.look?.board) return;
  state.syncing = true;
  synced = Date.now();
  render();
  try {
    const a = await ask('sync', { older, ...(state.m ? { have: state.m.stamp } : {}) });
    trouble(null);
    take(a);
    if (extras && state.url) await load(state.url);
  } catch (e) {
    trouble(e.message);
  }
  state.syncing = false;
  render();
}
async function threads() {
  const a = await ask('threads').catch(() => state.threads);
  if (JSON.stringify(a) === JSON.stringify(state.threads)) return;
  state.threads = a;
  render();
}
function route() {
  const url = location.hash.startsWith('#/task/') ? decodeURIComponent(location.hash.slice(7)) : null;
  if (url !== state.url) {
    Object.assign(state, { url, whole: state.kept.get(url) ?? null, error: null, start: false, sure: false, made: false, contents: false });
    if (url) load(url);
  }
  render();
}
const view = id => () => {
  state.view = id;
  state.words = $('search').value = '';
  render();
};
$('views').append(el('button', { role: 'tab', 'data-view': 'board', onclick: view('board') }, L('Board', 'Доска')), el('button', { role: 'tab', 'data-view': 'project', onclick: view('project') }, L('By project', 'По проектам')));
$('sync').append(draw('sync'));
$('sync').setAttribute('aria-label', L('Ask GitHub', 'Обновить с GitHub'));
$('sync').onclick = () => sync();
$('search').placeholder = L('Search the tasks', 'Поиск по задачам');
$('search').setAttribute('aria-label', $('search').placeholder);
$('search').oninput = e => {
  state.words = e.target.value.trim();
  render();
};
addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && $('menu').matches(':popover-open')) return;
  if (e.key === 'Escape') {
    if (document.activeElement === $('search') && $('search').value) {
      state.words = $('search').value = '';
      render();
    } else if (typing) document.activeElement.blur();
    else if (state.url) go(null)();
  } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.code === 'Slash') (e.preventDefault(), $('search').focus());
  }
});
addEventListener('hashchange', route);
night.addEventListener('change', render);
wide.addEventListener('change', render);
setInterval(() => {
  if (document.hidden) return;
  if (Date.now() - looked > 3000) look();
  if (Date.now() - synced > 120000) sync(60000);
}, 1000);
setInterval(() => document.hidden || threads(), 5000);
document.addEventListener('visibilitychange', () => document.hidden || look().then(() => sync(60000)));
const extras = window.taskKitPanel?.({state, taskList, decision, L, el, popup, draw, change, again, decided, copyFor, ask, view, go, render, rows, live, say, trouble, load, threads, take, sync, threadFor});
await look();
route();
extras?.ready();
threads();
sync(60000);
