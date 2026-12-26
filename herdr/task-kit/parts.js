// What the tab is made of.
import { div, svg } from 'gpui-kit';
import { h_flex, v_flex } from 'gpui-base';
import { settings, shared } from 'herdr';
import { again, decided, doing, sign, tint } from './model.js';
import { change, dark, showMenu, store, undo } from './store.js';
import { L, stateText } from './words.js';

const OURS = ['board', 'comet', 'open', 'globe', 'play', 'copy', 'reload', 'waiting', 'doing', 'todo', 'idea', 'idle', 'done', 'contents', 'columns', 'more', 'trash', 'up'];
export const FONT = () => shared('kit.font')?.ui ?? 'Geist';
const zoom = () => settings()?.zoom || 1;
// Where the pointer is in the element that heard of it, in the pixels we write.
export const inside = e => (e.local_position ? [e.local_position.x / zoom(), e.local_position.y / zoom()] : null);
export const icon = (name, size = 14, color) => {
  const el = svg(`mods/${OURS.includes(name) ? 'task-kit' : 'workspace-chrome'}/${name}.svg`).size(size).flex_none();
  return color ? el.text_color(color) : el;
};
export const spinner = (size = 13) => icon('comet', size).spin(1300);
// The press must not go on to what stands under the button.
export const still = el => el.on_mouse_down('left', (_e, cx) => cx.stop_propagation());
export const pressed = press => (_e, cx) => {
  cx.stop_propagation();
  press(cx);
  cx.notify();
};
// What stands before a task in every list: how far it is.
export const signOf = (task, size = 15) => {
  const [name, color] = sign(task, store.m);
  return icon(name, size, tint(color, dark()));
};
// The same as a button: another status is one press away.
export const status = (t, task, size = 15) => still(h_flex().id(`tk-st-${task.id}`).size(23).m(-4).flex_none().items_center().justify_center().rounded(6).cursor_pointer()).hover(s => s.bg(t.selected)).tooltip(L('Change the status', 'Сменить статус')).accessibility_label(L('Change the status', 'Сменить статус')).on_click(pressed(() => showMenu(task))).child(signOf(task, size));
// The right button opens the menu of a task everywhere.
export const menu = (el, task) => el.on_mouse_down('right', (_e, cx) => {
  cx.stop_propagation();
  showMenu(task);
});
// The row under the pointer: `place` is the list or the board that draws it.
export const hovered = (el, place, task) => el.relative().on_hover((over, cx) => {
  if (over) place.hot = task.id;
  else if (place.hot === task.id) place.hot = null;
  else return;
  cx.notify();
});
// What is done with a task most often, over its row while the pointer is there: it takes no room from the words.
export const tools = (t, place, task) => {
  if (place.hot !== task.id || !store.m) return [];
  const to = decided(task, store.m);
  // The next row slides under a pointer that has just pressed: the second half of a double press must not reach it.
  const one = (id, glyph, label, press) => iconButton(t, `tk-q-${id}-${task.id}`, glyph, label, () => {
    if (Date.now() - (place.pressed ?? 0) < 400) return;
    place.pressed = Date.now();
    press();
  }).size(24);
  return [still(h_flex().id(`tk-q-${task.id}`)).absolute().top(3).right(8).p(2).gap(1).items_center().rounded(8).border_1().border_color(t.border).bg(t.popover).shadow_sm()
    .children(to ? [one('to', 'todo', L(`Decided: to “${to}”`, `Решил делать: в «${to}»`), () => change(task, 'move', { to }))] : [])
    .child(task.open ? one('done', 'check', L('Done', 'Готово'), () => change(task, 'done')) : one('again', 'reload', L('Open again', 'Открыть снова'), () => change(task, ...again(task, store.m))))
    .child(one('more', 'more', L('Status and more', 'Статус и другое'), () => showMenu(task)))
    .child(one('delete', 'trash', L('Delete…', 'Удалить…'), () => showMenu(task, true)))];
};
// One press closes a task, so for a few seconds another brings it back where it stood.
export const undoing = t => (store.undo ? [h_flex().flex_none().mx(12).my(10).h(40).pl(12).pr(5).gap(9).items_center().rounded(9).border_1().border_color(t.border).bg(t.popover).shadow_sm().text_size(12.5)
  .child(icon('done', 15, tint('GREEN', dark()))).child(div().flex_1().min_w(0).truncate().child(store.undo.dropped ? L(`Will not be done: ${store.undo.title}`, `Не буду делать: ${store.undo.title}`) : L(`Done: ${store.undo.title}`, `Готово: ${store.undo.title}`)))
  .child(button(t, 'tk-undo', L('Undo', 'Вернуть'), () => undo()))] : []);
// Between two rows, from where their words begin.
export const rule = (t, left) => div().h(1).ml(left).mr(16).bg(t.border);
export const dot = (color, size = 8) => div().size(size).flex_none().rounded(size / 2).bg(color);

export const iconButton = (t, id, glyph, label, press, { size = 14, on = false } = {}) =>
  still(h_flex().id(id).size(28).flex_none().items_center().justify_center().rounded(6).text_color(on ? t.foreground : t.dim).cursor_pointer()).when(on, x => x.bg(t.selected))
    .hover(s => s.bg(t.hover).text_color(t.foreground)).active(s => s.opacity(0.6))
    .tooltip(label).accessibility_label(label).on_click(pressed(press)).child(typeof glyph === 'string' ? icon(glyph, size) : glyph);
export const button = (t, id, label, press, { main = false, glyph = null, busy = false, off = false } = {}) =>
  still(h_flex().id(id).h(30).px(11).gap(6).flex_none().items_center().rounded(7).text_size(12.5).border_1().cursor_pointer())
    .border_color(main ? t.solid : t.border).text_color(main ? t.solid_foreground : t.foreground).when(main, x => x.bg(t.solid).font_medium())
    .hover(s => (main ? s.opacity(0.86) : s.bg(t.hover))).active(s => s.opacity(0.65)).when(!busy && !off, x => x.on_click(pressed(press))).when(busy || off, x => x.opacity(0.5))
    .children(busy ? [spinner(13)] : glyph ? [icon(glyph, 13)] : []).child(label);
// One of several: the chosen one is filled.
export const pill = (t, id, label, on, press, { color = null, side = null } = {}) =>
  still(h_flex().id(id).h(26).px(9).gap(6).flex_none().items_center().rounded(13).text_size(12.5).border_1().cursor_pointer())
    .border_color(on ? t.muted : t.border).text_color(on ? t.foreground : t.muted).when(on, x => x.bg(t.selected).font_medium())
    .hover(s => s.bg(t.hover).text_color(t.foreground)).active(s => s.opacity(0.65)).on_click(pressed(press))
    .children(color ? [dot(color, 7)] : []).child(label).children(side === null ? [] : [div().text_color(t.dim).font_normal().child(String(side))]);
export const tab = (t, id, label, on, press) =>
  still(h_flex().id(id).h(36).gap(5).min_w(0).items_center().border_b(2).border_color(on ? t.foreground : '#00000000').text_color(on ? t.foreground : t.muted).cursor_pointer()).when(on, x => x.font_medium())
    .hover(s => s.text_color(t.foreground)).on_click(pressed(press)).child(div().min_w(0).truncate().child(label));
export const empty = (t, text) => div().px(16).py(12).text_size(12.5).line_height('19px').text_color(t.dim).child(text);
export const plain = (t, id, name, press, mark = null) => h_flex().id(id).min_h(30).mx(6).px(10).gap(10).items_center().rounded(7).cursor_pointer().hover(s => s.bg(t.hover)).on_click(pressed(press)).children(mark ? [mark] : []).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(name));

const LIVE = { works: ['#4493f8', '#0969da'], asks: ['#d29922', '#9a6700'], broke: ['#f85149', '#cf222e'], rests: ['#3fb950', '#1a7f37'] };
export const liveColor = s => LIVE[s][dark() ? 0 : 1];
export const live = (t, thread, words = true) => {
  const s = doing(thread);
  const c = liveColor(s);
  return h_flex().flex_none().gap(5).items_center().text_size(12).text_color(c).child(s === 'works' ? spinner(12) : dot(c, 7)).children(words ? [stateText(s)] : []);
};
export const labels = (t, list, most = 3) => [...list.slice(0, most).map(([name, color]) => h_flex().flex_none().max_w(150).gap(4).items_center().child(dot(color ? `#${color}` : t.dim, 6)).child(div().min_w(0).truncate().child(name))), ...(list.length > most ? [div().flex_none().child(`+${list.length - most}`)] : [])];
export const progress = (t, task) => h_flex().flex_none().gap(5).items_center().child(h_flex().w(34).h(4).rounded(2).bg(t.selected).child(div().h(4).rounded(2).bg(tint('GREEN', dark())).w(34 * (task.done / task.total)))).child(`${task.done}/${task.total}`);
// The shape of what is still being read.
export const bones = (t, n) =>
  v_flex().loop('opacity', { from: 0.45, to: 1, period: 1200 }).children(Array.from({ length: n }, (_, i) => v_flex().h(46).px(16).gap(7).justify_center().child(div().w([230, 280, 190, 250][i % 4]).h(9).rounded(4).bg(t.selected)).child(div().w(90).h(7).rounded(4).bg(t.hover))));
