// The tab: what is on the board, what waits for the person first, and the open issues of one project; a task to read and to give to an agent.
// It changes nothing itself: agents record, move and close tasks, so a wish goes to the chat as words.
import { div } from 'gpui-kit';
import { h_flex, v_flex, Input, InputState, ScrollHandle, Scrollbar } from 'gpui-base';
import { checking, layout, nextCommand, run, theme, window } from 'herdr';
import { Detail } from './detail.js';
import { ago, filters, ideas, issues, nested, search, sections, tiles, tint } from './model.js';
import { bones, button, dot, empty, FONT, hovered, icon, iconButton, live, menu, pill, plain, pressed, progress, rule, spinner, status, still, tab, tools, undoing } from './parts.js';
import { browse, dark, keepFresh, look, SELF, showBoard, store, sync, tell, watch } from './store.js';
import { agoText, L } from './words.js';

// Rows of a list drawn before the person asks for more.
const PAGE = 120;

const node = (id, n = layout()) => (n?.id === id ? n : (n?.children ?? []).map(c => node(id, c)).find(Boolean));
const shown = () => window()?.active !== false && window()?.visible !== false && !node('panel')?.hidden && node('panel-body')?.active === SELF;

export class Panel {
  constructor(cx) {
    this.cx = cx;
    this.list = ScrollHandle.new();
    // only: the project the board is narrowed to, picking: its choice is on screen. state: the one column shown, null is all of them.
    // repo: the one whose issues are on screen, null follows the thread. closed: sections folded away. open: tasks whose subtasks are shown.
    Object.assign(this, { tab: 'mine', only: null, picking: false, state: null, repo: null, choosing: false, limit: PAGE });
    this.open = new Set();
    this.closed = new Set();
    this.words = InputState.new({ placeholder: L('Search the tasks', 'Поиск по задачам') });
    this.words.on('change', (_e, cx) => {
      this.top();
      cx.notify();
    });
    this.detail = new Detail(cx);
    if (checking()) return;
    cx.spawn(() => look());
    keepFresh(cx, shown);
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        if (c === 'close') run('layout.hide', { id: 'panel' });
        if (c === 'find') {
          this.detail.close();
          this.words.focus();
          cx.notify();
        }
      }
    });
  }
  top() {
    this.limit = PAGE;
    this.list.scroll_to_item(0);
  }

  draw() {
    watch();
    const t = theme();
    const { m } = store;
    const el = v_flex().id('tk').size_full().min_h(0).text_size(13).text_color(t.foreground).font_family(FONT()).key_context('TaskKit').on_key_down((e, cx) => {
      if (e.key !== 'escape') return;
      if (this.detail.url) this.detail.back();
      else if (this.choosing) this.choosing = false;
      else if (this.words.value()) this.words.set_value('');
      else if (this.tab !== 'project' && this.picking) this.picking = false;
      else if (this.tab === 'mine' && this.state !== null) this.state = null;
      else return;
      cx.stop_propagation();
      cx.notify();
    });
    if (m && this.detail.url) return el.child(div().flex_1().min_h(0).child(this.detail.draw(t))).children(undoing(t));
    return el.child(this.head(t, m)).children(m ? [this.field(t), this.words.value().trim() ? div().h(1).flex_none().bg(t.border) : this.tabs(t, m)] : [])
      .children(m && this.tab !== 'project' && !this.words.value().trim() ? [this.filter(t, m)] : [])
      .children(store.error && m ? [this.trouble(t, store.error)] : []).child(this.body(t, m)).children(undoing(t));
  }
  trouble(t, text) {
    return h_flex().flex_none().px(16).py(8).gap(8).items_start().border_b(1).border_color(t.border).text_size(12.5).line_height('18px').child(div().pt(5).child(dot(t.ansi1, 7))).child(div().flex_1().min_w(0).child(text));
  }
  head(t, m) {
    return h_flex().h(44).flex_none().pl(16).pr(8).gap(2).items_center()
      .child(h_flex().flex_1().min_w(0).gap(8).items_center().child(icon('board', 16)).child(div().min_w(0).truncate().text_size(14).font_semibold().child(m?.board.title ?? L('Tasks', 'Задачи'))))
      .children(m ? [
        iconButton(t, 'tk-sync', store.busy ? spinner(14) : 'reload', `${L('Ask GitHub', 'Обновить с GitHub')} · ${agoText(ago(m.at))}`, () => sync()),
        iconButton(t, 'tk-columns', 'columns', L('The board over the whole window', 'Доска на весь экран'), () => showBoard(this.only)),
        iconButton(t, 'tk-browser', 'globe', L('Open in the browser', 'Открыть в браузере'), () => browse()),
      ] : []);
  }
  field(t) {
    return h_flex().flex_none().h(32).mx(12).mb(6).px(9).gap(7).items_center().rounded(8).border_1().border_color(t.input)
      .child(icon('search', 14, t.dim)).child(div().flex_1().min_w(0).child(Input.new(this.words)))
      .children(this.words.value() ? [iconButton(t, 'tk-clear', 'x', L('Clear', 'Очистить'), () => this.words.set_value(''), { size: 12 })] : []);
  }
  // The repository on the second tab: chosen by hand, or the one of the thread on screen.
  where(m) {
    return this.repo ?? store.here?.repo ?? m.projects[0]?.repo ?? null;
  }
  tabs(t, m) {
    const go = id => () => {
      this.choosing = id === 'project' && this.tab === 'project' ? !this.choosing : false;
      this.tab = id;
      this.top();
    };
    const repo = this.where(m);
    // Ideas wait for no one, so they stand apart from what is to do.
    const kept = ideas(m, this.only);
    if (!kept && this.tab === 'ideas') this.tab = 'mine';
    const name = m.projects.find(p => p.repo.toLowerCase() === repo?.toLowerCase())?.name ?? repo?.split('/')[1];
    return h_flex().h(37).flex_none().px(16).gap(16).items_end().border_b(1).border_color(t.border)
      .child(tab(t, 'tk-mine', L('Board', 'Доска'), this.tab === 'mine', go('mine')))
      .children(kept ? [tab(t, 'tk-ideas', L('Ideas', 'Идеи'), this.tab === 'ideas', go('ideas')).child(div().text_size(12).text_color(t.dim).child(String(kept.length)))] : [])
      .children(repo ? [tab(t, 'tk-project', name, this.tab === 'project', go('project')).child(icon('chevron-down', 12, t.dim))] : [])
      .child(div().flex_1()).children(this.tab !== 'project' && filters(m, this.tab === 'ideas').length > 1 ? [this.narrow(t)] : []);
  }
  // The project the board is narrowed to, and the way to another.
  narrow(t) {
    return still(h_flex().id('tk-narrow').h(26).mb(5).mr(-6).px(8).gap(5).min_w(0).items_center().rounded(7).text_size(12.5).text_color(this.only ? t.foreground : t.muted).cursor_pointer()).when(Boolean(this.only) || this.picking, x => x.bg(t.selected))
      .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(pressed(() => (this.picking = !this.picking)))
      .child(div().min_w(0).truncate().child(this.only ?? L('All projects', 'Все проекты'))).child(icon('chevron-down', 12, t.dim));
  }
  // Every column with its count, to see at a glance and to choose from.
  filter(t, m) {
    const apart = this.tab === 'ideas';
    const known = filters(m, apart);
    if (this.only && !known.some(p => p.name === this.only)) this.only = null;
    const all = apart ? [] : tiles(m, this.only).filter(c => c.role !== 'idea');
    if (!apart && this.state !== null && !all.some(c => c.id === this.state)) this.state = null;
    const only = name => () => {
      Object.assign(this, { only: name, picking: false });
      this.top();
    };
    const go = id => () => {
      this.state = this.state === id ? null : id;
      this.top();
    };
    if (apart && !this.picking) return div().h(6).flex_none();
    return v_flex().flex_none().w_full().pt(10).pb(8).gap(8)
      .children(this.picking ? [h_flex().w_full().flex_wrap().px(12).gap(6).child(pill(t, 'tk-f', L('All', 'Все'), !this.only, only(null))).children(known.map(p => pill(t, `tk-f-${p.name}`, p.name, this.only === p.name, only(p.name), { side: p.n })))] : [])
      .children(apart ? [] : [h_flex().w_full().px(12).gap(5).children(all.map(c => {
        const [on, color, name] = [this.state === c.id, tint(c.color, dark()), c.name ?? L('No column', 'Без колонки')];
        return still(v_flex().id(`tk-t-${c.id}`).flex_1().min_w(0).h(48).px(7).gap(2).justify_center().rounded(9).border_1().cursor_pointer()).tooltip(name).accessibility_label(`${name}, ${c.n}`)
          .border_color(on ? color : t.border).when(on, x => x.bg(t.selected)).hover(s => s.bg(t.hover)).active(s => s.opacity(0.7)).on_click(pressed(go(c.id)))
          .child(h_flex().gap(5).items_center().child(c.role ? icon(c.role, 13, color) : dot(color, 8)).child(div().text_size(14).font_semibold().text_color(c.n ? t.foreground : t.dim).child(String(c.n))))
          .child(div().w_full().truncate().text_size(11).text_color(on ? t.foreground : t.muted).child(name));
      }))]);
  }
  body(t, m) {
    let items;
    if (!m) items = this.start(t);
    else if (this.words.value().trim()) items = this.found(t, m);
    else if (this.tab === 'mine') items = this.mine(t, m);
    else if (this.tab === 'ideas') items = this.ideas(t, m);
    else items = this.choosing ? this.projects(t, m) : this.project(t, m);
    return div().flex_1().min_h(0).relative()
      .child(v_flex().id(`tk-body-${this.tab}`).absolute().inset_0().overflow_y_scroll().track_scroll(this.list).on_hover((over, cx) => {
        // A row that has gone from under a still pointer never hears that it was left.
        if (over || !this.hot) return;
        this.hot = null;
        cx.notify();
      }).pt(4).pb(16).children(items.map(x => div().w_full().flex_none().child(x))))
      .child(Scrollbar.vertical(`tk-body-${this.tab}`).absolute().inset_0());
  }
  most(t, list, row) {
    return [...list.slice(0, this.limit).map(row), ...(list.length > this.limit ? [plain(t, 'tk-more', L(`Show ${list.length - this.limit} more`, `Показать ещё ${list.length - this.limit}`), () => (this.limit += PAGE * 2))] : [])];
  }

  // Before the first tasks: no board yet, or GitHub is being asked for the first time.
  start(t) {
    const { look: a, error, busy } = store;
    if (busy || (!a && !error)) return [div().h(6), bones(t, 6)];
    if (a?.none !== 'board') return [empty(t, error ?? L('GitHub has not answered yet.', 'GitHub ещё не ответил.')), h_flex().px(16).child(button(t, 'tk-again', L('Ask again', 'Спросить ещё раз'), () => sync()))];
    return [
      empty(t, L('Your tasks from all projects stand on one board of GitHub Projects. An agent sets it up: it takes the board you have or makes a new private one, and adds your projects.', 'Задачи из всех проектов собираются на одной доске GitHub Projects. Её настроит агент: возьмёт готовую или создаст новую, закрытую, и добавит твои проекты.')),
      h_flex().px(16).child(button(t, 'tk-setup', L('Ask in the chat', 'Попросить в чате'), () => tell(L('Set my tasks up with task-kit ', 'Настрой мои задачи через task-kit ')), { main: true, glyph: 'square-pen' })),
    ];
  }

  // --- A task in a list

  row(t, x, { depth = 0, kids = 0, open = false, column = false, project = true } = {}) {
    const thread = store.threads[x.url];
    // Under its task a subtask is one line: the project is known, its status says enough.
    const small = depth > 0;
    const facts = small && !x.total ? [] : [
      ...(small ? [] : project ? [div().flex_none().child(x.place.split('/').at(-1))] : [div().flex_none().child(`#${x.number}`)]),
      ...(column && (x.column || !x.open) ? [div().flex_none().child(x.open ? x.column : L('closed', 'закрыта'))] : []),
      ...(!project && !small && x.status ? [div().flex_none().child(x.status)] : []),
      ...(x.stranger ? [div().flex_none().text_color(t.working).child(L(`by ${x.author}`, `от ${x.author}`))] : []),
      ...(x.total ? [kids ? still(h_flex().id(`tk-o-${x.id}`).h(20).ml(-5).px(5).gap(4).flex_none().items_center().rounded(5).cursor_pointer()).tooltip(open ? L('Fold the subtasks', 'Свернуть подзадачи') : L('Show the subtasks', 'Показать подзадачи')).hover(s => s.bg(t.selected).text_color(t.foreground)).on_click(pressed(() => (open ? this.open.delete(x.url) : this.open.add(x.url)))).child(icon(open ? 'chevron-down' : 'chevron-right', 11, t.muted)).child(progress(t, x)) : progress(t, x)] : []),
    ];
    return hovered(menu(h_flex().id(`tk-${x.id}`), x), this, x).mx(6).pl(10 + depth * 22).pr(10).py(small ? 7 : 9).gap(9).items_start().rounded(8).cursor_pointer().hover(s => s.bg(t.hover)).active(s => s.bg(t.selected)).on_click(pressed(() => this.detail.open(x.url)))
      .child(h_flex().flex_none().h(19).items_center().child(status(t, x)))
      .child(v_flex().flex_1().min_w(0).gap(4).child(div().w_full().max_h(38).overflow_hidden().line_height('19px').when(!x.open, d => d.text_color(t.muted)).child(x.title))
        .children(facts.length ? [h_flex().w_full().h(18).gap(9).items_center().overflow_hidden().text_size(12).text_color(t.muted).children(facts)] : []))
      .child(h_flex().flex_none().h(19).items_center().text_size(12).text_color(t.dim).child(thread ? live(t, thread) : small && x.status ? x.status : agoText(ago(x.at)))).children(tools(t, this, x));
  }
  // Rows with a light line between them; what is unfolded under a task stands under it.
  rows(t, list, more = {}) {
    return this.most(t, list, ({ task: x, depth, kids, open, made }, i) => {
      const next = list[i + 1];
      const el = made
        ? h_flex().id(`tk-d-${x.id}`).h(32).mx(6).pl(10 + depth * 22).pr(10).gap(9).items_center().rounded(8).cursor_pointer().text_size(12.5).text_color(t.muted).hover(s => s.bg(t.hover)).on_click(pressed(() => this.detail.open(x.url))).child(icon('done', 15, t.dim)).child(L(`${made} done`, `Сделано ${made}`))
        : this.row(t, x, { depth, kids, open, ...more });
      return next ? v_flex().w_full().child(el).child(rule(t, 40 + Math.min(depth, next.depth) * 22)) : el;
    });
  }
  mine(t, m) {
    const out = [];
    const one = this.state !== null;
    for (const c of sections(m, this.only, this.state).filter(c => c.role !== 'idea')) {
      const { id } = c;
      const folded = !one && this.closed.has(id);
      const color = tint(c.color, dark());
      out.push(h_flex().id(`tk-s-${id}`).h(32).mx(8).px(8).mt(out.length ? 14 : 0).mb(2).gap(9).items_center().rounded(8).bg(t.hover).cursor_pointer().hover(s => s.bg(t.selected)).on_click(pressed(() => (one ? (this.state = null) : folded ? this.closed.delete(id) : this.closed.add(id))))
        .child(c.role ? icon(c.role, 15, color) : h_flex().w(15).justify_center().child(dot(color, 8))).child(div().min_w(0).truncate().font_semibold().child(c.name ?? L('Without a column', 'Без колонки'))).child(div().flex_none().text_color(t.dim).child(String(c.tasks.length)))
        .child(div().flex_1()).child(one ? h_flex().gap(5).items_center().text_size(12).text_color(t.muted).child(L('All tasks', 'Все задачи')).child(icon('x', 11)) : icon(folded ? 'chevron-right' : 'chevron-down', 12, t.dim)));
      if (folded) continue;
      if (!c.tasks.length) out.push(empty(t, c.role === 'waiting' ? L('Nothing needs you now.', 'Сейчас ничего не ждёт.') : L('Nothing here.', 'Здесь пусто.')).pl(40));
      out.push(...this.rows(t, nested(m, c.tasks, this.open)));
    }
    if (!m.tasks.some(x => x.card) && !one) out.push(empty(t, L('The board is empty. Tell an agent what has to be done, and it records the task.', 'На доске пусто. Скажи агенту, что нужно сделать, и он запишет задачу.')));
    for (const [repo, why] of m.failed) out.push(empty(t, L(`${repo} did not answer: ${why}`, `${repo} не отвечает: ${why}`)));
    return out;
  }
  ideas(t, m) {
    const list = ideas(m, this.only);
    return list.length ? this.rows(t, nested(m, list, this.open)) : [empty(t, L('No ideas yet. Say “write down an idea” in any chat, and it stands here.', 'Идей пока нет. Скажи в любом чате «запиши идею», и она встанет сюда.'))];
  }
  projects(t, m) {
    const go = repo => () => {
      Object.assign(this, { repo, choosing: false });
      this.top();
    };
    const here = store.here?.repo;
    return [
      ...m.projects.map(p => {
        const n = m.tasks.filter(x => x.open && x.repo.toLowerCase() === p.repo.toLowerCase()).length;
        return h_flex().id(`tk-p-${p.repo}`).min_h(42).mx(6).px(10).py(5).gap(10).items_center().rounded(7).cursor_pointer().hover(s => s.bg(t.hover)).on_click(pressed(go(p.repo)))
          .child(v_flex().flex_1().min_w(0).gap(1).child(h_flex().gap(7).items_center().child(div().min_w(0).truncate().child(p.name)).children(p.repo === here ? [div().flex_none().text_size(12).text_color(t.dim).child(L('this thread', 'этот тред'))] : [])).children(p.what ? [div().w_full().truncate().text_size(12).text_color(t.muted).child(p.what)] : []))
          .child(div().flex_none().text_size(12).text_color(t.dim).child(String(n)));
      }),
      plain(t, 'tk-p-add', L('Ask an agent to add a project', 'Попросить агента добавить проект'), () => tell(L('Add a project to my tasks: ', 'Добавь в мои задачи проект: ')), icon('plus', 13, t.muted)),
    ];
  }
  project(t, m) {
    const repo = this.where(m);
    if (!m.projects.some(p => p.repo.toLowerCase() === repo.toLowerCase())) return [
      empty(t, L(`${repo} is not among your projects yet: its tasks are not asked for.`, `${repo} ещё нет среди проектов, поэтому его задачи не запрашиваются.`)),
      h_flex().px(16).child(button(t, 'tk-join', L('Ask in the chat', 'Попросить в чате'), () => tell(L(`Add this project to my tasks: ${repo} `, `Добавь этот проект в мои задачи: ${repo} `)), { glyph: 'square-pen' })),
    ];
    const list = issues(m, repo, this.open);
    if (!list.length) return [empty(t, L('No open issues.', 'Открытых задач нет.'))];
    return this.rows(t, list, { project: false, column: true });
  }
  found(t, m) {
    const list = search(m, this.words.value());
    return list.length ? this.rows(t, list.map(task => ({ task, depth: 0 })), { column: true }) : [empty(t, L('Nothing found among open tasks and the board.', 'Среди открытых задач и на доске ничего не нашлось.'))];
  }
}
