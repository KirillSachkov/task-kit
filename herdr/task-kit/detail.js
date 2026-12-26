// One task: its text, what is under it, what was said, and the way to give it to an agent.
import { div } from 'gpui-kit';
import { h_flex, v_flex, Scrollbar, ScrollHandle, TextView } from 'gpui-base';
import { ago, doing, tint } from './model.js';
import { button, caption, dot, empty, icon, iconButton, labels, live, pill, pressed, progress, spinner } from './parts.js';
import { act, ask, browse, dark, openThread, outside, store, tell } from './store.js';
import { agoText, L } from './words.js';

export class Detail {
  constructor(cx) {
    Object.assign(this, { cx, url: null, whole: null, trail: [], busy: false, error: null, start: false, agent: null, tree: false, sure: false });
    this.kept = new Map();
    this.scroll = ScrollHandle.new();
  }
  open(url, back = true) {
    if (this.url && back && this.url !== url) this.trail.push(this.url);
    Object.assign(this, { url, whole: this.kept.get(url) ?? null, error: null, start: false, sure: false, copied: false });
    this.scroll.scroll_to_item(0);
    this.load();
  }
  back() {
    const url = this.trail.pop();
    if (url) this.open(url, false);
    else this.close();
  }
  close() {
    Object.assign(this, { url: null, whole: null, trail: [] });
  }
  load() {
    const { url } = this;
    this.cx.spawn(async () => {
      try {
        const whole = await ask('task', { url });
        if (this.kept.size > 40) this.kept.clear();
        this.kept.set(url, whole);
        if (this.url === url) this.whole = whole;
      } catch (e) {
        if (this.url === url) this.error = e.message;
      }
      this.cx.notify();
    });
  }
  // The thread opens as soon as it is there.
  give(data) {
    if (this.busy) return;
    const { url } = this;
    Object.assign(this, { busy: true, error: null });
    this.cx.spawn(async () => {
      try {
        const a = await act('start', { url, ...data });
        this.start = false;
        if (a.thread) openThread(a.thread);
      } catch (e) {
        if (this.url === url) this.error = e.message;
      }
      this.busy = false;
      this.cx.notify();
    });
  }
  copy() {
    this.cx.spawn(async () => {
      try {
        this.cx.write_to_clipboard((await ask('text', { url: this.url })).text);
        this.copied = true;
        this.cx.timer.after(1600, () => {
          this.copied = false;
          this.cx.notify();
        });
      } catch (e) {
        this.error = e.message;
      }
      this.cx.notify();
    });
  }

  draw(t) {
    const { m } = store;
    // The list knows what was changed just now, the whole task what the list doesn't: a closed one, one of another project.
    const x = m.at.get(this.url) ?? this.whole?.task;
    const ref = x?.ref ?? this.url.split('/').slice(-3).join('/').replace('/issues/', '#');
    const head = h_flex().h(44).flex_none().px(8).gap(2).items_center().border_b(1).border_color(t.border)
      .child(iconButton(t, 'tk-back', 'chevron-left', L('Back', 'Назад'), () => this.back(), { size: 15 }))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(ref))
      .child(iconButton(t, 'tk-web', 'globe', L('Open on the page of tasks', 'Открыть на странице задач'), () => browse(this.url)))
      .child(iconButton(t, 'tk-out', 'open', L('Open on GitHub', 'Открыть на GitHub'), () => outside(this.url)));
    const body = [];
    if (this.error) body.push(h_flex().mx(16).mt(12).px(11).py(8).gap(8).items_start().rounded(8).border_1().border_color(t.border).bg(t.hover).text_size(12.5).line_height('18px').child(div().pt(5).child(dot(t.ansi1, 7))).child(div().flex_1().min_w(0).child(this.error)));
    if (x) body.push(...this.top(t, m, x), ...this.text(t, m));
    else if (!this.error) body.push(h_flex().p(20).child(spinner(16)));
    return v_flex().size_full().min_h(0).child(head).child(div().flex_1().min_h(0).relative()
      .child(v_flex().id('tk-task').absolute().inset_0().overflow_y_scroll().track_scroll(this.scroll).pb(28).children(body.map(b => div().w_full().flex_none().child(b))))
      .child(Scrollbar.vertical('tk-task').absolute().inset_0()));
  }
  top(t, m, x) {
    const thread = store.threads[x.url];
    const line = () => h_flex().w_full().flex_wrap().px(16).gap(6);
    const parent = x.parent ? m.at.get(x.parent) : null;
    const facts = [
      div().flex_none().child(L(`by ${x.author}, ${agoText(ago(Date.parse(x.created)))} ago`, `${x.author}, ${agoText(ago(Date.parse(x.created)))} назад`)),
      ...(x.open ? (x.column ? [h_flex().flex_none().gap(5).items_center().child(dot(tint(m.columns.find(c => c.name === x.column)?.color, dark()), 7)).child(x.column)] : []) : [div().flex_none().child(L('closed', 'закрыта'))]),
      ...(x.status ? [div().id('tk-status').flex_none().tooltip(L('The status of the issue itself: the project keeps it', 'Статус самого Issue: его ведёт проект')).child(x.status)] : []),
      ...(x.total ? [progress(t, x)] : []), ...labels(t, x.labels, 8), ...x.who.map(w => div().flex_none().child(`@${w}`)),
    ];
    const out = [
      ...(x.parent ? [h_flex().id('tk-up').mx(10).mt(10).px(6).h(26).gap(6).items_center().rounded(6).text_size(12.5).text_color(t.muted).cursor_pointer().hover(s => s.bg(t.hover)).on_click(pressed(() => this.open(x.parent))).child(icon('layers', 13)).child(div().min_w(0).truncate().child(L(`Part of “${parent?.title ?? x.parent.split('/').at(-1)}”`, `Часть задачи «${parent?.title ?? x.parent.split('/').at(-1)}»`)))] : []),
      div().px(16).pt(x.parent ? 4 : 14).text_size(17).line_height('23px').font_semibold().child(x.title),
      h_flex().w_full().flex_wrap().px(16).pt(7).pb(12).gap(9).items_center().text_size(12).text_color(t.muted).children(facts),
    ];
    if (thread) out.push(h_flex().mx(16).mb(10).pl(12).pr(6).h(40).gap(10).items_center().rounded(8).border_1().border_color(t.border).child(live(t, thread)).child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(m.agents.find(a => a.id === thread.agent)?.name ?? thread.agent)).child(button(t, 'tk-thread', L('Open the thread', 'Открыть тред'), () => openThread(thread.thread), { main: doing(thread) !== 'works' })));
    const agent = x.open && !thread && m.start && m.agents.length;
    out.push(line().children([
      ...(agent ? [button(t, 'tk-start', L('Give to an agent', 'Отдать агенту'), () => (this.start = !this.start), { main: !this.start, glyph: 'play', busy: this.busy })] : []),
      // What else is wanted, to accept, to answer, to put off, the person says to an agent in their own words.
      button(t, 'tk-tell', L('To the chat', 'В чат'), () => tell(L(`The task “${x.title}” ${x.url}: `, `Задача «${x.title}» ${x.url}: `)), { glyph: 'square-pen' }),
      button(t, 'tk-copy', this.copied ? L('Copied', 'Скопировано') : L('Copy', 'Скопировать'), () => this.copy(), { glyph: this.copied ? 'check' : 'copy' }),
    ]));
    if (this.start && agent) out.push(this.starting(t, m, x));
    return out;
  }
  starting(t, m, x) {
    const agent = this.agent ?? (m.agents.some(a => a.id === m.agent) ? m.agent : m.agents[0].id);
    const go = () => this.give({ agent, worktree: this.tree, stranger: this.sure });
    return v_flex().mx(16).mt(8).p(12).gap(10).rounded(10).border_1().border_color(t.border).bg(t.hover)
      .child(h_flex().w_full().flex_wrap().gap(6).children(m.agents.map(a => pill(t, `tk-a-${a.id}`, a.name, a.id === agent, () => (this.agent = a.id)))))
      .children(m.start === 'herdr' ? [h_flex().id('tk-tree').gap(8).items_center().cursor_pointer().text_size(12.5).text_color(t.muted).on_click(pressed(() => (this.tree = !this.tree))).child(h_flex().size(16).flex_none().items_center().justify_center().rounded(4).border_1().border_color(this.tree ? t.solid : t.input).when(this.tree, d => d.bg(t.solid).text_color(t.solid_foreground)).children(this.tree ? [icon('check', 11)] : [])).child(L('In a git worktree of its own', 'В отдельном worktree'))] : [])
      .children(x.stranger ? [h_flex().id('tk-sure').gap(8).items_start().cursor_pointer().text_size(12.5).line_height('18px').on_click(pressed(() => (this.sure = !this.sure))).child(h_flex().mt(1).size(16).flex_none().items_center().justify_center().rounded(4).border_1().border_color(this.sure ? t.solid : t.working).when(this.sure, d => d.bg(t.solid).text_color(t.solid_foreground)).children(this.sure ? [icon('check', 11)] : [])).child(div().flex_1().min_w(0).child(L(`${x.author} has no say in this repository. I have read the text and give it to the agent.`, `${x.author} – посторонний в этом репозитории. Текст прочитан, можно отдать агенту.`)))] : [])
      .child(h_flex().child(button(t, 'tk-go', L('Start', 'Начать'), go, { main: true, busy: this.busy, off: x.stranger && !this.sure })));
  }
  text(t, m) {
    const w = this.whole;
    if (!w) return this.error ? [] : [h_flex().px(16).pt(18).child(spinner(14))];
    const md = (id, text) => TextView.markdown(id, text).raw_html(false).selectable(true).on_link_click(url => this.follow(url)).w_full().text_size(14).line_height('22px');
    return [
      div().h(1).mx(16).mt(16).mb(6).bg(t.border),
      w.body.trim() ? div().px(16).py(6).child(md(`tk-md-${this.url}`, w.body)) : empty(t, L('There is no text.', 'Текста нет.')),
      ...(w.under.length ? [caption(t, `${L('Subtasks', 'Подзадачи')} · ${w.under.length}`), ...w.under.map(u => h_flex().id(`tk-u-${u.id}`).min_h(32).mx(6).px(10).py(5).gap(9).items_start().rounded(7).cursor_pointer().hover(s => s.bg(t.hover)).on_click(pressed(() => this.open(u.url)))
        .child(div().pt(3).child(icon(u.open ? 'square' : 'check', 13, u.open ? t.dim : tint('GREEN', dark())))).child(div().flex_1().min_w(0).line_height('19px').when(!u.open, d => d.text_color(t.muted)).child(u.title))
        .children(store.threads[u.url] ? [live(t, store.threads[u.url])] : u.open && u.status ? [div().flex_none().text_size(12).text_color(t.dim).child(u.status)] : []))] : []),
      ...(w.comments.length ? [caption(t, `${L('Comments', 'Комментарии')} · ${w.comments.length + w.earlier}`)] : []),
      ...(w.earlier ? [empty(t, L(`${w.earlier} earlier ones are on GitHub.`, `Более ранние (${w.earlier}) – на GitHub.`))] : []),
      ...w.comments.map((c, i) => v_flex().px(16).py(8).gap(4).child(h_flex().gap(7).items_center().text_size(12).text_color(t.muted).child(div().font_medium().text_color(t.foreground).child(c.author)).children(c.stranger ? [div().text_color(t.working).child(L('a stranger', 'посторонний'))] : []).child(agoText(ago(Date.parse(c.at))))).child(md(`tk-cm-${this.url}-${i}`, c.text))),
    ];
  }
  follow(url) {
    if (/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/.test(url)) this.open(url);
    else if (/^(https?|mailto):/i.test(url)) outside(url);
    this.cx.notify();
  }
}
