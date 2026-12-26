// What the person does with a task by hand: another column, done, off the board, away for good.
import { div } from 'gpui-kit';
import { h_flex, v_flex } from 'gpui-base';
import { closeOverlay, theme } from 'herdr';
import { choices, tint } from './model.js';
import { button, dot, FONT, icon, pressed } from './parts.js';
import { change, dark, store, watch } from './store.js';
import { choiceText, L } from './words.js';

export class Menu {
  constructor(p) {
    Object.assign(this, { p, sure: false });
  }
  draw() {
    watch();
    const t = theme();
    const x = store.m?.at.get(this.p.task.url) ?? this.p.task;
    const box = v_flex().w_full().p(5).gap(1).text_size(13).text_color(t.foreground).font_family(FONT());
    if (!store.m) return box;
    const act = (ask, data) => () => {
      closeOverlay(this.p.overlay);
      change(x, ask, data);
    };
    if (this.sure) return box.p(12).gap(10)
      .child(div().w_full().font_semibold().line_height('18px').child(L('Delete the task for good?', 'Удалить задачу навсегда?')))
      .child(div().w_full().text_size(12.5).line_height('18px').text_color(t.muted).child(L('Its text and comments go too, GitHub does not give them back. To only put it away, mark it as not needed.', 'Текст и комментарии тоже исчезнут, GitHub их не вернёт. Чтобы просто убрать её, отметь «Не нужна».')))
      .child(h_flex().gap(8).child(button(t, 'tk-m-yes', L('Delete', 'Удалить'), act('delete')).text_color(t.ansi1)).child(button(t, 'tk-m-no', L('Cancel', 'Отмена'), () => (this.sure = false))));
    const row = (id, mark, name, press, { on = false, color = t.foreground } = {}) => h_flex().id(`tk-m-${id}`).w_full().h(30).px(9).gap(9).items_center().rounded(6).text_color(color).cursor_pointer().hover(s => s.bg(t.hover)).active(s => s.bg(t.selected)).on_click(pressed(press))
      .child(h_flex().w(15).flex_none().justify_center().child(mark)).child(div().flex_1().min_w(0).truncate().child(name)).children(on ? [icon('check', 13, t.muted)] : []);
    return box
      .children(choices(x, store.m).map((c, i) => row(`c${i}`, c.role ? icon(c.role, 15, tint(c.color, dark())) : dot(tint(c.color, dark()), 8), choiceText(c), c.on ? () => closeOverlay(this.p.overlay) : act(c.ask, c.to ? { to: c.to } : {}), { on: c.on })))
      .child(div().h(1).mx(4).my(4).bg(t.border))
      .children(x.open && (x.card || !x.parent) && store.m.columns.some(c => c.role === 'todo') ? [row('first', icon('up', 14, t.muted), L('Do it next', 'Поставить первой'), act('first'))] : [])
      .children(x.open ? [row('drop', icon('x', 13, t.muted), L('Not needed', 'Не нужна'), act('done', { dropped: true }))] : [])
      .children(x.card ? [row('off', icon('minus', 13, t.muted), L('Take off the board', 'Убрать с доски'), act('off'))] : [])
      .child(row('delete', icon('trash', 14, t.ansi1), L('Delete…', 'Удалить…'), () => (this.sure = true), { color: t.ansi1 }));
  }
}
