# task-kit in BB

[Русский](README.ru.md)

The **Tasks** panel uses the web page from this checkout and calls the installed
`~/.local/bin/task-kit ask` on the BB server machine. It opens no port.
Set up task-kit first. For launches, configure `start` in task-kit's
`config.json` with a command that accepts `{agent}` and reads the prompt on stdin.
The panel offers detected Codex and Claude providers. Thread titles beginning
with `[job:ann/shop#7]` or `[home:ann/shop#7]` show progress on the matching task.

From the repository root with Node.js, npm and BB 0.52.1:

```sh
cd bb
npm ci && npm test && npm run build
bb plugin doctor .
bb plugin install "$PWD"
```

Keep this directory. To roll back, run `bb plugin disable task-kit` or install
the previous built directory with the same install command from there.

## Assigning a task

1. Open a card and choose **Assign to an agent**. Check the agent, add optional private instructions or choose a saved profile under Profiles and settings.
2. Select **Start work**. Work starts in a chat. A board task moves to In progress.
3. **Open chat** shows the conversation. **Reply** sends a private message. The chat menu offers Check delivery.
4. After reviewing the result, choose **More → Complete task**. The same menu lets you copy an assignment without starting work, post on GitHub, edit, attach files or add dependencies. Click the status below the title to change columns.

## Working in the panel

Set the language with `task-kit lang en` or `task-kit lang ru` and reopen the panel. In automatic mode the panel follows BB. BB registers the sidebar label from the plugin build. Rebuild and reinstall to change that label after switching languages.

Build and use the CLI and the panel from the same revision. BB calls
`ask -` with JSON on stdin. The previous binary cannot read these requests.
The project checkout and the personal board are separate from plugin storage.

- Switch between board, project and list. Folders and sorting in the list do
  not reorder GitHub. Click + New task to record an idea or a task.
- Edit, comment, transfer and link existing issues under Relationships.
  Take an issue off the personal board before linking it as a subtask.
  Check the destination. A public repository needs explicit permission.
  A comment goes to GitHub only. The card shows the last 30 comments, up to
  100 subtasks and dependencies per direction and 20 closing pull requests
  with the latest commit check rollup. Priority and Due date or Target date
  are read from the matching GitHub Projects card when present.
- Delegate with a saved provider and private instructions. The configured
  launcher decides model, permissions and workspace. It can return its BB
  thread id on stdout. Open blockers prevent a new launch.
  If a launch returns no thread, check BB. Attach the thread manually or
  unlock the launch only after verifying that no work started.
- A title marker seeds a durable link. Open Tasks in a thread to attach it,
  or enter its id on a card. Detaching preserves the chat. Reply sends only
  to that thread and may resume it. For an approval, open the original form.
  Idle does not mean accepted. Check delivery shows the last reply in the BB queue.
  If BB did not confirm the attempt or the queue entry disappeared, check
  the thread before retrying.
- Pick an issue via @ or # for a reference with current open/closed state.
  The assignment text stays in the source project. A response containing
  `::task-kit{issue="ann/shop#7"}` on its own line opens a live card on click.
- File copies (up to 2 MiB each), thread links, folders and profiles stay on
  the personal BB server. Files are not automatically sent to a thread or
  published. The panel follows transfers performed here. External transfers
  may require manual relinking. Use only on a personal trusted server.

Run `npm test`, `npm run build` and `bb plugin doctor .` inside this folder.
