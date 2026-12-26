// The tasks in Herdr: a tab beside Files and Changes. The program task-kit answers what is asked (src/ask.rs);
// herdr-kit takes requests to open a thread or to write into the message field (its docs/architecture.md, "Tabs of other mods").
// The board over the whole window and the menu of a task are the same mod with props.role. model.js knows what an answer means, store.js keeps it for both, panel.js, window.js, detail.js and menu.js draw.
import { View } from 'gpui-kit';
import { props } from 'herdr';
import { Menu } from './menu.js';
import { Panel } from './panel.js';
import { Window } from './window.js';

export default class TaskKit extends View {
  init(_props, cx) {
    const p = props();
    this.part = p?.role === 'menu' ? new Menu(p) : p?.role ? new Window(p, cx) : new Panel(cx);
  }
  render(cx) {
    return this.part.draw(cx);
  }
}
