// The tasks in Herdr: a tab beside Files and Changes. The program task-kit answers what is asked (src/ask.rs);
// herdr-kit takes requests to open a thread or to write into the message field (its docs/architecture.md, "Tabs of other mods").
// model.js knows what an answer means, store.js keeps it, panel.js, detail.js and form.js draw.
import { View } from 'gpui-kit';
import { Panel } from './panel.js';

export default class TaskKit extends View {
  init(_props, cx) {
    this.panel = new Panel(cx);
  }
  render(cx) {
    return this.panel.draw(cx);
  }
}
