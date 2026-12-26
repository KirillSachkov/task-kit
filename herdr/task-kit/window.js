// The board over the whole window: every column side by side, and the task that was pressed on the right.
import { div } from 'gpui-kit';
import { h_flex, v_flex, Input, InputState, ScrollHandle, Scrollbar } from 'gpui-base';
import { checking, closeOverlay, theme } from 'herdr';
import { Detail } from './detail.js';
import { ago, board, filters, tint } from './model.js';
import { dot, empty, FONT, hovered, icon, iconButton, inside, live, menu, pill, plain, pressed, progress, spinner, status, still, tools, undoing } from './parts.js';
import { browse, change, dark, look, store, sync, watch } from './store.js';
import { agoText, L } from './words.js';

// Cards of a column drawn before the person asks for more.
const PAGE = 40;

export class Window {
  constructor(p, cx) {
    Object.assign(this, { p, cx, only: p.only ?? null });
    this.handle = cx.focus_handle();
    this.across = ScrollHandle.new();
    // folded: columns shown as a narrow strip; what is closed begins so. open: tasks whose subtasks are shown. limits: how much of a column is drawn.
    this.folded = new Set(['done']);
    this.open = new Set();
    this.limits = new Map();
    this.words = InputState.new({ placeholder: L('Search the board', 'Поиск по доске') });
    this.words.on('change', (_e, cx) => cx.notify());
    this.detail = new Detail(cx, { leave: () => this.close() });
    if (checking()) return;
    this.handle.focus();
    cx.spawn(() => look());
  }
  // --- A card is carried to another column

  carry(el) {
    return el
      .on_mouse_move((e, cx) => {
        if (!this.drag) return;
        this.at = inside(e);
        cx.notify();
      })
      .on_window_mouse_move((e, cx) => {
        const d = this.drag;
        if (!d) return;
        if (e.pressed_button !== 'left') this.drag = null;
        else if (!d.far && Math.hypot(e.position.x - d.x, e.position.y - d.y) > 8) d.far = true;
        cx.notify();
      })
      .on_window_mouse_up('left', (_e, cx) => {
        const d = this.drag;
        this.drag = null;
        if (!d?.far) return;
        // The press that ends here is no press on a card.
        this.dropped = Date.now();
        const to = this.over;
        if (to && to.id !== d.from) change(d.task, 'move', { to: to.name });
        cx.notify();
      });
  }
  carried(t) {
    if (!this.drag?.far || !this.at) return [];
    return [div().absolute().left(this.at[0] + 8).top(this.at[1] + 6).w(236).px(11).py(9).rounded(9).border_1().border_color(t.accent).bg(t.popover).shadow_lg().opacity(0.94).line_height('19px').child(this.drag.task.title)];
  }
  close() {
    closeOverlay(this.p.overlay);
  }
  show(url, column) {
    this.detail.open(url);
    // The task takes room from the columns: the one it stands in stays in sight.
    this.cx.timer.after(30, () => {
      this.across.scroll_to_item(column);
      this.cx.notify();
    });
  }
  draw() {
    watch();
    const t = theme();
    const { m } = store;
    return this.carry(v_flex().id('tk-window').relative()).track_focus(this.handle).key_context('TaskKitWindow').size_full().min_h(0).rounded(12).overflow_hidden().border_1().border_color(t.input).bg(t.popover).text_size(13).text_color(t.foreground).font_family(FONT())
      .on_key_down((e, cx) => {
        if (e.key === 'escape') {
          if (this.detail.url) this.detail.back();
          else if (this.words.value()) this.words.set_value('');
          else this.close();
        } else if (e.key === 'f' && (e.modifiers?.platform || e.modifiers?.control)) this.words.focus();
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(this.head(t, m))
      .children(store.error && m ? [h_flex().flex_none().px(16).py(8).gap(8).items_center().border_b(1).border_color(t.border).text_size(12.5).child(dot(t.ansi1, 7)).child(div().flex_1().min_w(0).child(store.error))] : [])
      .child(h_flex().flex_1().min_h(0).items_stretch().bg(t.background)
        .child(m ? this.columns(t, m) : div().flex_1().p(20).child(spinner(18)))
        .children(m && this.detail.url ? [div().w(460).flex_none().min_h(0).border_l(1).border_color(t.border).bg(t.popover).child(this.detail.draw(t))] : []))
      .children(undoing(t))
      .children(this.carried(t));
  }
  head(t, m) {
    const known = m ? filters(m) : [];
    if (this.only && !known.some(p => p.name === this.only)) this.only = null;
    const only = name => () => (this.only = name);
    return h_flex().h(50).flex_none().pl(16).pr(10).gap(8).items_center().border_b(1).border_color(t.border)
      .child(icon('board', 17)).child(div().flex_none().max_w(260).truncate().text_size(15).font_semibold().child(m?.board.title ?? L('Tasks', 'Задачи')))
      .child(h_flex().id('tk-w-only').flex_1().min_w(0).ml(8).gap(6).overflow_x_scroll().children(known.length > 1 ? [pill(t, 'tk-w-all', L('All', 'Все'), !this.only, only(null)), ...known.map(p => pill(t, `tk-w-${p.name}`, p.name, this.only === p.name, only(p.name), { side: p.n }))] : []))
      .child(h_flex().w(220).flex_none().h(30).px(9).gap(7).items_center().rounded(8).border_1().border_color(t.input).child(icon('search', 14, t.dim)).child(div().flex_1().min_w(0).child(Input.new(this.words))))
      .children(m ? [iconButton(t, 'tk-w-sync', store.busy ? spinner(14) : 'reload', `${L('Ask GitHub', 'Обновить с GitHub')} · ${agoText(ago(m.at))}`, () => sync())] : [])
      .child(iconButton(t, 'tk-w-web', 'globe', L('Open in the browser', 'Открыть в браузере'), () => browse()))
      .child(iconButton(t, 'tk-w-x', 'x', L('Close', 'Закрыть'), () => this.close()));
  }
  columns(t, m) {
    const all = board(m, this.only, this.words.value());
    return div().flex_1().min_w(0).min_h(0).relative()
      .child(h_flex().id('tk-w-columns').absolute().inset_0().overflow_x_scroll().track_scroll(this.across).items_stretch().p(12).gap(14).children(all.map((c, i) => this.column(t, c, i))))
      .child(Scrollbar.horizontal('tk-w-columns').absolute().inset_0());
  }
  column(t, c, at) {
    const color = tint(c.color, dark());
    const name = c.name ?? L('Without a column', 'Без колонки');
    const mark = c.role ? icon(c.role, 15, color) : dot(color, 8);
    const count = div().flex_none().text_color(t.dim).child(String(c.tasks.length));
    // Where a card may be let go: a column that has a name.
    const goal = el => (c.name === null ? el : el.on_mouse_move(() => this.drag && (this.over = c)));
    const here = Boolean(this.drag?.far) && this.over?.id === c.id && this.drag.from !== c.id;
    const fold = pressed(() => (this.folded.has(c.id) ? this.folded.delete(c.id) : this.folded.add(c.id)));
    if (this.folded.has(c.id)) return goal(v_flex().id(`tk-w-c-${c.id}`)).w(40).flex_none().min_h(0).pt(10).gap(8).items_center().rounded(10).bg(here ? t.selected : t.hover).cursor_pointer().tooltip(name).accessibility_label(`${name}, ${c.tasks.length}`).hover(s => s.bg(t.selected)).on_click(fold).child(mark).child(count);
    const limit = this.limits.get(c.id) ?? PAGE;
    const cards = c.tasks.slice(0, limit).map(x => this.card(t, x, at, c.id));
    if (!cards.length) cards.push(div().px(4).py(6).text_size(12.5).text_color(t.dim).child(c.role === 'waiting' && !this.words.value().trim() ? L('Nothing needs you now.', 'Сейчас ничего не ждёт.') : L('Nothing here.', 'Здесь пусто.')));
    if (c.tasks.length > limit) cards.push(plain(t, `tk-w-more-${c.id}`, L(`Show ${c.tasks.length - limit} more`, `Показать ещё ${c.tasks.length - limit}`), () => this.limits.set(c.id, limit + PAGE * 2)));
    return goal(v_flex().id(`tk-w-g-${c.id}`)).flex_1().min_w(236).min_h(0).rounded(10).when(here, x => x.bg(t.hover))
      .child(h_flex().id(`tk-w-c-${c.id}`).h(36).mb(4).flex_none().px(10).gap(8).items_center().rounded(8).cursor_pointer().hover(s => s.bg(t.hover)).tooltip(L('Fold the column', 'Свернуть колонку')).on_click(fold).child(mark).child(div().min_w(0).truncate().font_semibold().child(name)).child(count))
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id(`tk-w-l-${c.id}`).absolute().inset_0().overflow_y_scroll().pb(10).gap(8).children(cards.map(x => div().w_full().flex_none().child(x))))
        .child(Scrollbar.vertical(`tk-w-l-${c.id}`).absolute().inset_0()));
  }
  card(t, x, at, from) {
    const thread = store.threads[x.url];
    const kids = (store.m.under.get(x.url) ?? []).filter(k => k.open);
    const open = kids.length > 0 && this.open.has(x.url);
    const on = this.detail.url === x.url;
    const bar = x.total ? [kids.length ? still(h_flex().id(`tk-w-o-${x.id}`).h(20).mx(-5).px(5).gap(4).flex_none().items_center().rounded(5).cursor_pointer()).tooltip(open ? L('Fold the subtasks', 'Свернуть подзадачи') : L('Show the subtasks', 'Показать подзадачи')).hover(s => s.bg(t.selected).text_color(t.foreground))
      .on_click(pressed(() => (open ? this.open.delete(x.url) : this.open.add(x.url)))).child(icon(open ? 'chevron-down' : 'chevron-right', 11, t.muted)).child(progress(t, x)) : progress(t, x)] : [];
    const press = pressed(() => Date.now() - (this.dropped ?? 0) > 300 && this.show(x.url, at));
    return hovered(v_flex().id(`tk-w-h-${x.id}`), this, x).w_full().rounded(9).when(this.drag?.far && this.drag.task.url === x.url, d => d.opacity(0.4)).border_1().border_color(on ? t.accent : t.border).bg(t.popover)
      .child(menu(v_flex().id(`tk-w-k-${x.id}`), x).on_mouse_down('left', e => (this.drag = { task: x, from, x: e.position.x, y: e.position.y, far: false })).w_full().px(11).py(9).gap(7).rounded(9).cursor_pointer().hover(s => s.bg(t.hover)).active(s => s.bg(t.selected)).on_click(press)
        .child(div().w_full().line_height('19px').when(!x.open, d => d.text_color(t.muted)).child(x.title))
        .child(h_flex().w_full().gap(8).items_center().text_size(12).text_color(t.muted)
          .child(h_flex().flex_1().min_w(0).flex_wrap().gap(8).items_center().child(div().flex_none().child(x.place.split('/').at(-1))).children(x.stranger ? [div().flex_none().text_color(t.working).child(L(`by ${x.author}`, `от ${x.author}`))] : []).children(bar))
          .child(div().flex_none().text_color(t.dim).child(thread ? live(t, thread) : agoText(ago(x.at))))))
      .children(open ? [v_flex().w_full().pb(5).border_t(1).border_color(t.border).children(kids.map(k => menu(h_flex().id(`tk-w-u-${k.id}`), k).mx(4).px(7).py(6).gap(8).items_start().rounded(6).cursor_pointer().hover(s => s.bg(t.hover)).on_click(pressed(() => this.show(k.url, at)))
        .child(h_flex().h(18).flex_none().items_center().child(status(t, k, 14))).child(div().flex_1().min_w(0).text_size(12.5).line_height('18px').child(k.title))))] : [])
      .children(this.drag?.far ? [] : tools(t, this, x));
  }
}
